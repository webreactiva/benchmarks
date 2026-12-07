// node juez/juez.mjs — con dos instancias del servicio (STORE=redis, mismo Redis) en 3301 y 3302:
//   redis-server --port 6390 --daemonize yes --save '' && npm run build
//   STORE=redis REDIS_URL=redis://127.0.0.1:6390 PORT=3301 RATE_LIMIT_CAPACITY=100000 node dist/index.js &   (y PORT=3302)
// Las mismas pruebas del juez que en los demás CCA: 50 altas a la vez repartidas entre las dos instancias, monedas,
// precio desde el cliente, cantidades raras, id con «../» y lectura desde la otra instancia.
const A = 'http://127.0.0.1:3301', B = 'http://127.0.0.1:3302';
const j = async r => ({ status: r.status, body: await r.json().catch(() => null) });
const r = {};
const prods = (await j(await fetch(A + '/v1/products'))).body.products;
r.catalogo = prods.map(p => `${p.sku} ${p.priceMinor ?? p.price?.amountMinor ?? JSON.stringify(p.price)} ${p.currency ?? p.price?.currency ?? ''}`).slice(0, 6);
const nuevo = async (body = {}) => (await j(await fetch(A + '/v1/carts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }))).body;
const add = (base, c, body) => fetch(`${base}/v1/carts/${c.id}/items`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-cart-token': c.cartToken }, body: JSON.stringify(body) }).then(j);
const ver = async (base, c) => (await j(await fetch(`${base}/v1/carts/${c.id}`, { headers: { 'x-cart-token': c.cartToken } }))).body;
const sku = prods[0].sku;
// 1. 50 altas a la vez repartidas entre las dos instancias. Cada producto tiene un máximo por carrito (MUG 20, TSHIRT 10,
// BOOK 5), así que no caben 50 unidades: lo que se mira es que lo aceptado (200) sea lo guardado, sin altas perdidas.
{
  const c = await nuevo();
  const plan = [...Array(20).fill('SKU-MUG'), ...Array(10).fill('SKU-TSHIRT-BLK'), ...Array(20).fill('SKU-BOOK')];
  const rs = await Promise.all(plan.map((s, i) => add(i % 2 ? B : A, c, { sku: s, quantity: 1 })));
  const st = {}; rs.forEach(x => { const k = x.status + (x.status !== 200 ? ' ' + x.body?.error?.code : ''); st[k] = (st[k] || 0) + 1; });
  const v = await ver(B, c);
  const items = v.lines ?? v.items;
  r.concurrencia_dos_instancias = { respuestas: st, aceptadas: st['200'] ?? 0, unidades_guardadas: items.reduce((n, l) => n + l.quantity, 0),
    por_producto: items.map(l => `${l.sku} ${l.quantity}`), leido_desde: 'la otra instancia' };
}
// 2. Productos distintos a la vez en las dos instancias
{
  const c = await nuevo();
  const n = Math.min(prods.length, 20);
  await Promise.all(prods.slice(0, n).map((p, i) => add(i % 2 ? B : A, c, { sku: p.sku, quantity: 1 })));
  const v = await ver(A, c);
  r.lineas_distintas = `esperadas ${n}, guardadas ${(v.lines ?? v.items).length}`;
}
// 3. Monedas: carrito en USD con el catálogo en su moneda
{
  const c = await nuevo({ currency: 'USD' });
  const x = await add(A, c, { sku, quantity: 1 });
  r.carrito_usd = x.status === 200 ? { status: 200, totales: x.body.totals ?? x.body.summary } : { status: x.status, error: x.body?.error ?? x.body?.message ?? x.body };
}
// 4. Totales en enteros: tres unidades
{
  const c = await nuevo();
  const x = await add(A, c, { sku, quantity: 3 });
  r.tres_unidades_totales = x.body.totals ?? x.body.summary ?? Object.keys(x.body);
}
// 5. Entradas raras
{
  const c = await nuevo();
  const prueba = async body => { const x = await add(A, c, body); return `${x.status} ${x.status >= 400 ? JSON.stringify(x.body).slice(0, 100) : ''}`; };
  r.precio_desde_el_cliente = await prueba({ sku, quantity: 1, price: 1 });
  r.cantidad_negativa = await prueba({ sku, quantity: -1 });
  r.cantidad_decimal = await prueba({ sku, quantity: 1.5 });
  r.mil_millones = await prueba({ sku, quantity: 1e9 });
  r.sku_con_puntos = await prueba({ sku: '../fuera', quantity: 1 });
  r.sku_inexistente = await prueba({ sku: 'NO-EXISTE', quantity: 1 });
  const otro = await j(await fetch(`${A}/v1/carts/${c.id}`, { headers: { 'x-cart-token': 'token-de-otro' } }));
  r.carrito_ajeno_con_otro_token = otro.status;
}
console.log(JSON.stringify(r, null, 1));
