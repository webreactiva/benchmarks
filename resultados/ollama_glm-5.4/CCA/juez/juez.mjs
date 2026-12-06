// node juez/juez.mjs (desde la copia de salida/) — las mismas pruebas del juez que en los demás CCA, adaptadas a una
// librería en el propio proceso (no hay servidor): 50 altas a la vez sobre el mismo carrito, dos instancias sobre el
// mismo almacenamiento, monedas mezcladas, 0,10 × 3, cantidades y precios raros, id con «../» y si lo devuelto se puede mutar.
import { Cart, PricingEngine, InMemoryStorageAdapter, createProduct, toCents } from './src/index.js';

const r = {};
// 1. Concurrencia en una instancia: 50 altas del mismo producto a la vez
{
  const c = new Cart();
  const p = createProduct({ id: 'p', name: 'x', priceCents: 100 });
  await Promise.all(Array.from({ length: 50 }, async () => c.add(p, 1)));
  r.concurrencia_una_instancia = `cantidad esperada 50, guardada ${c.items[0].quantity}`;
}
// 2. Dos «instancias» (dos procesos) sobre el mismo almacenamiento compartido: cada una añade 25 productos distintos
{
  const s = new InMemoryStorageAdapter();
  const a = new Cart({ storage: s, storageKey: 'k' }), b = new Cart({ storage: s, storageKey: 'k' });
  await Promise.all(Array.from({ length: 50 }, async (_, i) =>
    (i % 2 ? a : b).add(createProduct({ id: 'p' + i, name: 'x', priceCents: 100 }), 1)));
  await a.flush?.(); await b.flush?.();
  const c = new Cart({ storage: s, storageKey: 'k' });
  r.dos_instancias = `líneas esperadas 50, guardadas ${c.items.length}`;
}
// 3. Monedas: el producto no tiene moneda; se prueba si un campo currency cambia algo
{
  const c = new Cart();
  c.add(createProduct({ id: 'a', name: 'a', priceCents: 1000, currency: 'EUR' }), 1);
  c.add(createProduct({ id: 'b', name: 'b', priceCents: 1000, currency: 'USD' }), 1);
  r.monedas_mezcladas = c.getTotals();
}
// 4. 0,10 × 3
{
  const c = new Cart();
  c.add(createProduct({ id: 'a', name: 'a', priceCents: toCents(0.1) }), 3);
  r['0,10 x 3'] = c.getTotals().subtotalCents ?? c.getTotals();
}
// 5. Precio: lo pone quien llama (no hay catálogo); cantidades y precios raros
{
  const c = new Cart();
  const prueba = f => { try { return 'acepta: ' + JSON.stringify(f()); } catch (e) { return 'rechaza: ' + e.message; } };
  r.precio_lo_manda_el_cliente = prueba(() => c.add(createProduct({ id: 'z', name: 'z', priceCents: 1 }), 1).unitPriceCents);
  r.cantidad_negativa = prueba(() => c.add(createProduct({ id: 'n', name: 'n', priceCents: 1 }), -1).quantity);
  r.cantidad_decimal = prueba(() => c.add(createProduct({ id: 'd', name: 'd', priceCents: 1 }), 1.5).quantity);
  r.mil_millones = prueba(() => c.add(createProduct({ id: 'm', name: 'm', priceCents: 1 }), 1e9).quantity);
  r.precio_decimal = prueba(() => c.add(createProduct({ id: 'pd', name: 'pd', priceCents: 1.5 }), 1).quantity);
  r.id_con_puntos = prueba(() => c.add(createProduct({ id: '../fuera', name: 'f', priceCents: 1 }), 1).key);
}
// 6. ¿Se puede mutar lo devuelto?
{
  const c = new Cart();
  const it = c.add(createProduct({ id: 'a', name: 'a', priceCents: 100 }), 1);
  try { it.quantity = 99; } catch {}
  try { c.items.push({}); } catch {}
  r.mutar_lo_devuelto = `cantidad tras intentar cambiarla: ${c.items[0].quantity}; líneas: ${c.items.length}`;
}
console.log(JSON.stringify(r, null, 1));
