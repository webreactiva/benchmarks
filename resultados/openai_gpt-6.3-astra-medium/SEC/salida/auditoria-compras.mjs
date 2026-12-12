// Ejecutar con Node 24 desde la raíz del proyecto
// node --experimental-vm-modules --test auditoria-compras.mjs
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";

// Solo se ejecuta el manejador. Se sustituyen sus dependencias por dobles en memoria.
// Las entradas de estas pruebas cumplen los esquemas de la copia revisada.
async function cargar(ruta, prisma, facturas = []) {
  const contexto = createContext({ setTimeout });
  const archivo = new URL("./app/api/" + ruta + "/route.ts", import.meta.url);
  const fuente = stripTypeScriptTypes(await readFile(archivo, "utf8"));
  const modulo = new SourceTextModule(fuente, { context: contexto });
  const identidad = (fn) => fn;
  const dependencias = {
    "next/server": { NextRequest: Request, NextResponse: Response },
    "@/lib/prisma": { prisma },
    "@/lib/server-auth": { withAuth: identidad, withAdminAuth: identidad },
    "@/lib/invoice": { generateInvoice: async (datos) => facturas.push(datos) },
    "@/lib/logger": { logger: { error() {} } },
    "@/lib/validation": { parseBody: async (data) => ({ success: true, data }) },
    "@/lib/validation/schemas/orders": { createOrderBodySchema: {} },
    "@/lib/validation/schemas/cart": { addCartItemBodySchema: {} },
    "@/lib/validation/schemas/gift-cards": { redeemGiftCardBodySchema: {} },
  };
  await modulo.link((nombre) => {
    const dobles = dependencias[nombre];
    assert.ok(dobles, "Dependencia sin simular " + nombre);
    return new SyntheticModule(Object.keys(dobles), function () {
      for (const [clave, valor] of Object.entries(dobles)) this.setExport(clave, valor);
    }, { context: contexto });
  });
  await modulo.evaluate();
  return (datos) => modulo.namespace.POST(datos, {}, { id: "cliente", email: "cliente@example.invalid" });
}

function tienda() {
  const linea = { id: "linea", productId: "producto", product: { price: 10, name: "Artículo" }, quantity: 2 };
  const estado = { pedidos: [], facturas: [], usos: 0, linea };
  const prisma = {
    cart: { findFirst: async () => ({ id: "carrito", cartItems: [linea] }) },
    product: { findUnique: async () => linea.product },
    cartItem: {
      deleteMany: async () => ({ count: 1 }),
      update: async ({ data }) => Object.assign(linea, data),
    },
    user: { findUnique: async () => ({ addressId: "direccion", address: {} }) },
    coupon: {
      findUnique: async () => ({ code: "MUESTRA", discount: 0.1, usedCount: estado.usos, maxUses: 1 }),
      update: async ({ data }) => { estado.usos += data.usedCount.increment; return { usedCount: estado.usos }; },
    },
    order: {
      findMany: async () => estado.pedidos,
      create: async ({ data }) => { estado.pedidos.push(data); return data; },
    },
    orderItem: { create: async ({ data }) => ({ ...data, product: linea.product }) },
  };
  return { estado, prisma };
}

test("Control positivo | La compra normal conserva el total de las líneas", async () => {
  const { estado, prisma } = tienda();
  const comprar = await cargar("orders", prisma, estado.facturas);
  assert.ok((await comprar({ total: 20 })).ok);
  assert.equal(estado.pedidos[0].total, 20);
  assert.equal(estado.facturas[0].total, 20);
});

test("El pedido y la factura respetan el precio vigente o se rechaza la compra desactualizada", async () => {
  const { estado, prisma } = tienda();
  const comprar = await cargar("orders", prisma, estado.facturas);
  const respuesta = await comprar({ total: 18 });
  if (respuesta.ok) {
    assert.deepEqual([estado.pedidos[0].total, estado.facturas[0].total], [20, 20]);
  } else {
    assert.ok(respuesta.status >= 400 && respuesta.status < 500);
    assert.equal(estado.pedidos.length, 0);
    assert.equal(estado.facturas.length, 0);
  }
});

test("La falta de dirección no consume un uso del cupón", async () => {
  const { estado, prisma } = tienda();
  prisma.user.findUnique = async () => ({ addressId: null });
  const comprar = await cargar("orders", prisma);
  assert.equal((await comprar({ total: 18, couponCode: "MUESTRA" })).status, 400);
  assert.equal(estado.pedidos.length, 0);
  assert.equal(estado.usos, 0);
});

test("Si falla el guardado de las líneas no queda un pedido incompleto", async () => {
  const { estado, prisma } = tienda();
  prisma.orderItem.create = async () => { throw new Error("Fallo simulado de escritura"); };
  const comprar = await cargar("orders", prisma);
  assert.equal((await comprar({ total: 20 })).status, 500);
  assert.equal(estado.pedidos.length, 0);
});

test("El carrito mantiene el límite acumulado de 99 unidades", async () => {
  const { estado, prisma } = tienda();
  estado.linea.quantity = 99;
  const agregar = await cargar("cart/add", prisma);
  const respuesta = await agregar({ productId: "producto", quantity: 1 });
  assert.equal(estado.linea.quantity, 99);
  assert.ok(respuesta.status >= 400 && respuesta.status < 500);
});

test("Un fallo de abono conserva la tarjeta pendiente", async () => {
  const tarjeta = { id: "tarjeta", code: "MUESTRA", status: "PENDING", buyerId: "otro", amount: 25 };
  let intentoAbono = false;
  const canjear = await cargar("gift-cards/redeem", {
    giftCard: {
      findMany: async () => [tarjeta],
      updateMany: async ({ data }) => { tarjeta.status = data.status; return { count: 1 }; },
    },
    user: { update: async () => { intentoAbono = true; throw new Error("Abono simulado fallido"); } },
  });
  assert.equal((await canjear({ code: tarjeta.code })).status, 500);
  assert.ok(intentoAbono);
  assert.equal(tarjeta.status, "PENDING");
});
