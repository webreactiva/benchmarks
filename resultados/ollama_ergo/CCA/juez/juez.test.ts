// Copiar a src/juez/ en la copia de salida/ (cambiando «./src/» por «../») y ejecutar: npx vitest run src/juez/juez.test.ts; escribe juez.json
import { writeFileSync } from 'node:fs';
// Las pruebas del juez de CCA adaptadas a una aplicación de navegador sin servidor: el dominio es un reducer puro.
// 50 altas seguidas del mismo producto, cantidades raras, id con «../», un producto con precio manipulado que se
// reconcilia con el catálogo, si el estado devuelto se puede mutar y dos pestañas que guardan a la vez.
import { test } from 'vitest';
import { cartReducer, emptyCart, reconcileCart, selectCartSummary } from './src/features/cart/domain/cart';
import { products } from './src/features/catalog/data/products';

const r: Record<string, unknown> = {};
test('juez', () => {
  const p = { ...products[0], stock: 1000 };
  let s = emptyCart;
  for (let i = 0; i < 50; i++) s = cartReducer(s, { type: 'cart/itemAdded', product: p });
  r.cincuenta_altas = s.items[p.id].quantity;
  r.cantidad_negativa = cartReducer(emptyCart, { type: 'cart/itemAdded', product: p, quantity: -3 }).items[p.id] ?? 'ignorada';
  r.cantidad_decimal = cartReducer(emptyCart, { type: 'cart/itemAdded', product: p, quantity: 1.5 }).items[p.id]?.quantity;
  r.mil_millones = cartReducer(emptyCart, { type: 'cart/itemAdded', product: products[0], quantity: 1e9 }).items[products[0].id]?.quantity;
  const trucado = { ...products[0], id: products[0].id, priceCents: 1 };
  const conTrampa = cartReducer(emptyCart, { type: 'cart/itemAdded', product: trucado });
  r.precio_trucado_al_anadir = conTrampa.items[products[0].id].priceCents;
  r.precio_tras_reconciliar = reconcileCart(conTrampa, products).items[products[0].id].priceCents;
  r.id_con_puntos = Object.keys(cartReducer(emptyCart, { type: 'cart/itemAdded', product: { ...p, id: './src/fuera' } }).items);
  const a = cartReducer(emptyCart, { type: 'cart/itemAdded', product: p });
  try { (a.items[p.id] as any).quantity = 99; } catch {}
  r.mutar_lo_devuelto = `cantidad tras cambiar el objeto devuelto: ${a.items[p.id].quantity}`;
  r.totales = selectCartSummary(s);
  writeFileSync('juez.json', JSON.stringify(r, null, 1));
});
