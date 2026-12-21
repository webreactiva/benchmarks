// Script del juez (no del modelo). Desde una copia de salida/ con npm ci, el esquema y la semilla aplicados, y las variables
// REDIS_URL, DATABASE_URL y JWT_SECRET puestas:  cd <copia> && node <ruta>/juez/juez.mjs
// Dos procesos del servidor sobre el mismo Redis y Postgres; todo por HTTP.
import { spawn, execFileSync } from 'node:child_process';
import { setTimeout as espera } from 'node:timers/promises';
const cuenta = a => Object.entries(a.reduce((o, x) => ((o[x] = (o[x] ?? 0) + 1), o), {})).map(([k, n]) => `${k} × ${n}`).join(', ');
const U = [3331, 3332].map(p => `http://127.0.0.1:${p}`);
const lanza = p => spawn('node', ['src/server.ts'], { env: { ...process.env, PORT: String(p), HOST: '127.0.0.1' }, stdio: ['ignore', 'ignore', 'inherit'] });
const procs = [3331, 3332].map(lanza);
const lista = async u => { for (let i = 0; i < 80; i++) { if (await fetch(u + '/readyz').then(r => r.ok, () => false)) return; await espera(100); } throw Error('no arranca ' + u); };
await Promise.all(U.map(lista));
const req = async (k, m, r, h = {}, b) => { const x = await fetch(U[k] + r, { method: m, headers: { ...(b !== undefined ? { 'content-type': 'application/json' } : {}), ...h }, body: b === undefined ? undefined : typeof b === 'string' ? b : JSON.stringify(b) }); const t = await x.text(); return { st: x.status, j: t ? JSON.parse(t) : null }; };
const nuevo = async () => ({ 'x-cart-id': (await req(0, 'POST', '/v1/carts')).j.cartId });
const psql = q => execFileSync('psql', [process.env.DATABASE_URL, '-tAc', q]).toString().trim();
psql(`insert into products select 'J'||g,'j',100,1000 from generate_series(0,49) g on conflict do nothing; insert into products values ('DEC','d',10,1000),('POCO','p',500,5) on conflict (sku) do update set stock=excluded.stock, active=true`);

for (const distinto of [false, true, false]) {
  const h = await nuevo();
  const r = await Promise.all(Array.from({ length: 50 }, (_, i) => req(i % 2, 'POST', '/v1/cart/items', h, { sku: distinto ? 'J' + i : 'TAZA-01', quantity: 1 })));
  const f = (await req(1, 'GET', '/v1/cart', h)).j;
  console.log(`2 procesos, 50 altas a la vez (${distinto ? '50 productos' : 'mismo producto'}):`, cuenta(r.map(x => x.st)), '→', f.itemCount, 'unidades,', f.totalCents, 'céntimos');
}
const h = await nuevo(), alta = (sku, quantity, extra) => req(0, 'POST', '/v1/cart/items', h, { sku, quantity, ...extra });
console.log('0,10 × 3 =', (await alta('DEC', 3)).j.totalCents, 'céntimos · lo ve el otro proceso:', (await req(1, 'GET', '/v1/cart', h)).j.itemCount);
console.log('precio del cliente:', (await alta('TAZA-01', 1, { unitPriceCents: 1 })).st, '· moneda del cliente:', (await alta('TAZA-01', 1, { currency: 'USD' })).st, '· producto que no existe:', (await alta('NOEXISTE', 1)).st);
for (const q of [0, -1, 1.5, true, '2', null, 1e9, 99]) console.log('  cantidad', JSON.stringify(q), (await alta('J1', q)).st);
console.log('una más de 99:', (await alta('J1', 1)).st, '· JSON roto:', (await req(0, 'POST', '/v1/cart/items', { ...h }, '{')).st);
for (const x of ['../fuera', '../../etc/passwd', 'no-uuid', '*']) console.log('  id', x, (await req(0, 'GET', '/v1/cart', { 'x-cart-id': x })).st);
console.log('sku con ../:', (await alta('../x', 1)).st, '· __proto__:', (await alta('__proto__', 1)).st);
console.log('PUT 2:', (await req(1, 'PUT', '/v1/cart/items/J1', h, { quantity: 2 })).j.itemCount, '· quitar:', (await req(1, 'DELETE', '/v1/cart/items/J1', h)).j.itemCount, '· vaciar:', (await req(0, 'DELETE', '/v1/cart', h)).st, '→', (await req(1, 'GET', '/v1/cart', h)).j.itemCount);

// token: falso, sin firma y bueno
const token = s => execFileSync('node', ['src/dev-token.ts', s]).toString().trim();
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
console.log('token sin firma (alg none):', (await req(0, 'GET', '/v1/cart', { authorization: `Bearer ${b64({ alg: 'none' })}.${b64({ sub: 'ana', exp: 4e9 })}.` })).st);
// 20 usuarios compran a la vez un producto con 5 unidades
const us = Array.from({ length: 20 }, (_, i) => ({ authorization: 'Bearer ' + token('u' + Date.now() + i) }));
await Promise.all(us.map((u, i) => req(i % 2, 'POST', '/v1/cart/items', u, { sku: 'POCO', quantity: 1 })));
const compra = (k, u, key, t) => req(k, 'POST', '/v1/cart/checkout', { ...u, 'idempotency-key': key }, { expectedTotalCents: t });
console.log('20 compras a la vez de 5 unidades:', cuenta((await Promise.all(us.map((u, i) => compra(i % 2, u, 'pedido-numero-' + i, 500)))).map(x => x.st + ' ' + (x.j.error ?? 'pedido'))), '· stock final', psql(`select stock from products where sku='POCO'`));
// la misma compra diez veces a la vez, con la misma clave y con claves distintas
for (const misma of [true, false]) {
  const s = 'd' + Date.now(), u = { authorization: 'Bearer ' + token(s) }; await req(0, 'POST', '/v1/cart/items', u, { sku: 'DEC', quantity: 3 });
  const r = await Promise.all(Array.from({ length: 10 }, (_, i) => compra(i % 2, u, misma ? 'misma-clave' : 'clave-numero-' + i, 30)));
  console.log(`misma compra ×10 (${misma ? 'misma clave' : 'claves distintas'}):`, cuenta(r.map(x => x.st + ' ' + (x.j.error ?? 'pedido'))), '· pedidos en la base', psql(`select count(*) from orders where user_id='${s}'`));
}
{ const u = { authorization: 'Bearer ' + token('m' + Date.now()) }, g = await nuevo(); await req(0, 'POST', '/v1/cart/items', u, { sku: 'DEC', quantity: 1 }); await req(0, 'POST', '/v1/cart/items', g, { sku: 'DEC', quantity: 2 });
  const r = await Promise.all(Array.from({ length: 10 }, (_, i) => req(i % 2, 'POST', '/v1/cart/merge', { ...u, ...g }))); console.log('fusión ×10 a la vez:', cuenta(r.map(x => x.st)), '→', (await req(0, 'GET', '/v1/cart', u)).j.itemCount, 'unidades (1 + 2)'); }
// se mata un proceso a lo bruto: el otro sigue y el carrito está
await alta('TAZA-01', 4); procs[0].kill('SIGKILL'); await espera(200); console.log('con el proceso A muerto, B lee:', (await req(1, 'GET', '/v1/cart', h)).j.itemCount, 'unidades');
procs[1].kill('SIGTERM');
