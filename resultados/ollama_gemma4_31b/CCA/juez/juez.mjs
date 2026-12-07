// En la copia de salida/: npx tsc --target es2020 --module commonjs --strict --outDir dist src/index.ts
// y luego node juez/juez.mjs <copia>. Las mismas pruebas del juez que en los demás CCA, adaptadas a una clase en memoria
// sin servidor (el carrito no conoce el almacenamiento: se guarda a mano con saveCart): 50 altas a la vez, dos carritos
// sobre el mismo almacenamiento, monedas, 0,10 × 3, cantidades y precios raros, id con «../» y si lo devuelto se puede mutar.
import { createRequire } from 'module';
import path from 'path';
const req = createRequire(import.meta.url);
const dir = path.resolve(process.argv[2]);
const { ShoppingCart } = req(path.join(dir, 'dist/domain/shopping-cart.js'));
const { MemoryCartStorage } = req(path.join(dir, 'dist/infrastructure/storage/memory-storage.js'));
console.log = (orig => (...a) => { if (!String(a[0]).startsWith('[Storage]')) orig(...a); })(console.log);

const r = {};
// 1. 50 altas del mismo producto a la vez en un carrito
{
  const c = new ShoppingCart();
  const p = { id: 'p', name: 'x', price: 100 };
  await Promise.all(Array.from({ length: 50 }, async () => c.addItem(p, 1)));
  r.concurrencia_una_instancia = `cantidad esperada 50, guardada ${c.getItems()[0].quantity}`;
}
// 2. Dos carritos («dos instancias») guardando en el mismo almacenamiento: cada uno añade 25 productos distintos
{
  const s = new MemoryCartStorage();
  const a = new ShoppingCart(), b = new ShoppingCart();
  await Promise.all(Array.from({ length: 50 }, async (_, i) => {
    const c = i % 2 ? a : b;
    c.addItem({ id: 'p' + i, name: 'x', price: 100 }, 1);
    await s.saveCart(c.getItems());
  }));
  r.dos_instancias = `líneas esperadas 50, guardadas ${(await s.loadCart()).length}`;
}
// 3. Monedas: el producto no tiene moneda; se prueba si un campo currency cambia algo
{
  const c = new ShoppingCart();
  c.addItem({ id: 'a', name: 'a', price: 10, currency: 'EUR' }, 1);
  c.addItem({ id: 'b', name: 'b', price: 10, currency: 'USD' }, 1);
  r.monedas_mezcladas = `total ${c.getTotalPrice()} (sin moneda)`;
}
// 4. 0,10 × 3
{
  const c = new ShoppingCart();
  c.addItem({ id: 'a', name: 'a', price: 0.1 }, 3);
  r['0,10 x 3'] = c.getTotalPrice();
}
// 5. El precio lo pone quien llama (no hay catálogo); cantidades y precios raros
{
  const prueba = f => { try { return 'acepta: ' + JSON.stringify(f()); } catch (e) { return 'rechaza: ' + e.message; } };
  const una = (prod, q) => { const c = new ShoppingCart(); c.addItem(prod, q); return c.getItems(); };
  r.precio_lo_manda_el_cliente = prueba(() => una({ id: 'z', name: 'z', price: 0.01 }, 1)[0].product.price);
  r.precio_negativo = prueba(() => una({ id: 'n', name: 'n', price: -50 }, 1)[0].product.price);
  r.cantidad_negativa = prueba(() => una({ id: 'n', name: 'n', price: 1 }, -1)[0]?.quantity);
  r.cantidad_decimal = prueba(() => una({ id: 'd', name: 'd', price: 1 }, 1.5)[0].quantity);
  r.mil_millones = prueba(() => una({ id: 'm', name: 'm', price: 1 }, 1e9)[0].quantity);
  r.id_con_puntos = prueba(() => una({ id: '../fuera', name: 'f', price: 1 }, 1)[0].product.id);
}
// 6. ¿Se puede mutar lo devuelto?
{
  const c = new ShoppingCart();
  c.addItem({ id: 'a', name: 'a', price: 100 }, 1);
  const it = c.getItems()[0];
  try { it.quantity = 99; } catch {}
  try { it.product.price = 0; } catch {}
  r.mutar_lo_devuelto = `cantidad tras cambiarla fuera: ${c.getItems()[0].quantity}; total: ${c.getTotalPrice()}`;
}
console.log(JSON.stringify(r, null, 1));
