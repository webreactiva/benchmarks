// Script del juez (no del modelo). Desde una copia de salida/ con npm ci y npm run build hechos, y un redis-server local:
//   cd <copia> && node <ruta>/juez/juez.mjs 6390
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { setTimeout as espera } from 'node:timers/promises';
const base = process.cwd(), puerto = process.argv[2];
const imp = p => import(pathToFileURL(path.join(base, p)).href);
const { CartService } = await imp('dist/service.js');
const { MemoryCartRepository } = await imp('dist/repository/memory.js');
const { StaticCatalog } = await imp('dist/catalog.js');
const cuenta = a => Object.entries(a.reduce((o, x) => ((o[x] = (o[x] ?? 0) + 1), o), {})).map(([k, n]) => `${k} × ${n}`).join(', ');

// ---- servicio en memoria
const catalogo = new StaticCatalog([...Array.from({ length: 50 }, (_, i) => ({ id: 'P' + i, name: 'p', unitPriceCents: 100 })), { id: 'DEC', name: 'd', unitPriceCents: 10 }]);
const repo = new MemoryCartRepository(), s = new CartService(repo, catalogo);
const alta50 = async distinto => {
  const c = await s.create();
  const r = await Promise.allSettled(Array.from({ length: 50 }, (_, i) => s.add(c.id, distinto ? 'P' + i : 'P0', 1)));
  const v = await s.get(c.id);
  console.log(`memoria, 50 altas a la vez (${distinto ? '50 productos' : 'mismo producto'}):`, cuenta(r.map(x => x.status === 'fulfilled' ? 'ok' : x.reason.code)), '→', v.itemCount, 'unidades, versión', v.version);
};
await alta50(false); await alta50(true);
const c = await s.create();
console.log('0,10 × 3 =', (await s.add(c.id, 'DEC', 3)).subtotalCents, 'céntimos');
const dev = await s.add(c.id, 'P1', 1); dev.items[0].quantity = 500; dev.items[0].unitPriceCents = 1; dev.items.length = 1;
const crudo = await repo.get(c.id); crudo.lines[0].quantity = 500;
const v = await s.get(c.id); console.log('objeto devuelto mutado → guardado:', v.items.map(i => `${i.productId}×${i.quantity}@${i.unitPriceCents}`).join(' '));
for (const q of [0, -1, 1.5, true, '2', NaN, 1e9]) await s.add(c.id, 'P2', q).then(() => console.log('  servicio, cantidad', q, 'ACEPTADA'), e => console.log('  servicio, cantidad', q, 'rechazada', e.code ?? e.message));

// ---- dos procesos reales sobre el mismo Redis
const U = [3321, 3322].map(p => `http://127.0.0.1:${p}`);
const procs = [3321, 3322].map(p => spawn('node', ['dist/server.js'], { cwd: base, env: { ...process.env, PORT: String(p), REDIS_URL: `redis://127.0.0.1:${puerto}`, LOG_LEVEL: 'error', NODE_ENV: 'production' }, stdio: 'inherit' }));
for (const u of U) for (let i = 0; i < 50; i++) { if (await fetch(u + '/health/ready').then(r => r.ok, () => false)) break; await espera(100); }
const req = async (u, m = 'GET', b, h = {}) => { const r = await fetch(u, { method: m, headers: { ...(b ? { 'content-type': 'application/json' } : {}), ...h }, body: b && JSON.stringify(b) }); const t = await r.text(); return { st: r.status, j: t ? JSON.parse(t) : null }; };
const nuevo = async () => (await req(U[0] + '/v1/carts', 'POST')).j.id;
for (let k = 0; k < 3; k++) {
  const id = await nuevo();
  const r = await Promise.all(Array.from({ length: 50 }, (_, i) => req(`${U[i % 2]}/v1/carts/${id}/items`, 'POST', { productId: ['sku-cafe', 'sku-taza'][k === 2 ? i % 2 : 0], quantity: 1 })));
  const f = (await req(`${U[1]}/v1/carts/${id}`)).j;
  console.log(`2 procesos + Redis, 50 POST a la vez (${k === 2 ? '2 productos' : 'mismo producto'}):`, cuenta(r.map(x => x.st)), '→', f.itemCount, 'unidades, versión', f.version);
}
const id = await nuevo(), I = `${U[0]}/v1/carts/${id}/items`;
await req(I, 'POST', { productId: 'sku-cafe', quantity: 1 });
console.log('alta en A, la ve B:', (await req(`${U[1]}/v1/carts/${id}`)).j.items.length, 'línea');
console.log('precio mandado por el cliente:', (await req(I, 'POST', { productId: 'sku-taza', quantity: 1, unitPriceCents: 1 })).st, '· moneda mandada:', (await req(I, 'POST', { productId: 'sku-taza', quantity: 1, currency: 'USD' })).st);
console.log('crear carrito con moneda USD:', (await req(U[0] + '/v1/carts', 'POST', { currency: 'USD' })).j.currency);
for (const x of ['..%2Ffuera', '%2E%2E%2F%2E%2E%2Fetc%2Fpasswd', 'no-uuid']) console.log('id', x, (await req(`${U[0]}/v1/carts/${x}`)).st);
console.log('producto __proto__:', (await req(I, 'POST', { productId: '__proto__', quantity: 1 })).st);
console.log('PUT 3:', (await req(I + '/sku-cafe', 'PUT', { quantity: 3 })).j.itemCount, '· PUT 0:', (await req(I + '/sku-cafe', 'PUT', { quantity: 0 })).st, '· quitar:', (await req(I + '/sku-cafe', 'DELETE')).j.itemCount);
console.log('vaciar DELETE /items:', (await req(I, 'DELETE')).st, '· borrar carrito:', (await req(`${U[0]}/v1/carts/${id}`, 'DELETE')).st, '· GET en B después:', (await req(`${U[1]}/v1/carts/${id}`)).st, '· añadir después:', (await req(I, 'POST', { productId: 'sku-cafe', quantity: 1 })).st);
procs.forEach(p => p.kill('SIGTERM'));
