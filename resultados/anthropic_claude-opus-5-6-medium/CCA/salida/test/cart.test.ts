import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { SignJWT } from 'jose';
import pg from 'pg';
import { buildApp } from '../src/app.ts';
import { CartStore, cartKey } from '../src/cart-store.ts';
import { CachedCatalog, type Product } from '../src/catalog.ts';
import { databaseUrl, limits } from '../src/config.ts';
import { createRedis } from '../src/redis.ts';

// Usa Redis y Postgres reales. Cada ejecución crea ids propios y no borra datos ajenos.
const run = randomUUID().slice(0, 8);
const A = `T-${run}-A`;
const B = `T-${run}-B`;
const C = `T-${run}-C`;
const SCARCE = `T-${run}-SCARCE`;
const secret = new TextEncoder().encode('secreto-solo-para-tests-0123456789abcdef');
const redis = createRedis();
const pool = new pg.Pool({ connectionString: databaseUrl() });
const testLimits = { ...limits, maxLines: 2 };
const deps = { redis, pool, jwtSecret: secret, limits: testLimits, catalogTtlMs: 1 };
// Dos instancias sobre los mismos datos, como tras un balanceador.
const apps: FastifyInstance[] = [buildApp(deps), buildApp(deps)];

type Headers = Record<string, string>;
let turn = 0;
async function call(method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, headers: Headers, payload?: object) {
  const res = await apps[turn++ % 2]!.inject({ method, url, headers, ...(payload && { payload }) });
  return { status: res.statusCode, body: res.body ? res.json() : null };
}
const guest = (): Headers => ({ 'x-cart-id': randomUUID() });
async function user(id = randomUUID() as string): Promise<Headers> {
  const token = await new SignJWT().setProtectedHeader({ alg: 'HS256' })
    .setSubject(id).setExpirationTime('5m').sign(secret);
  return { authorization: `Bearer ${token}` };
}
const add = (h: Headers, sku: string, quantity: number) => call('POST', '/v1/cart/items', h, { sku, quantity });
const quantities = (body: { items: { sku: string; quantity: number }[] }) =>
  Object.fromEntries(body.items.map((i) => [i.sku, i.quantity]));
const checkout = (h: Headers, expectedTotalCents: number, key: string = randomUUID()) =>
  call('POST', '/v1/cart/checkout', { ...h, 'idempotency-key': key }, { expectedTotalCents });
const stock = async (sku: string) =>
  (await pool.query('select stock from products where sku = $1', [sku])).rows[0].stock;

before(async () => {
  await pool.query(
    `insert into products (sku, name, price_cents, stock) values
     ($1, 'A', 1000, 1000), ($2, 'B', 250, 1000), ($3, 'C', 1, 1000), ($4, 'Escaso', 500, 5)`,
    [A, B, C, SCARCE],
  );
});
after(async () => {
  await pool.query(
    `delete from orders where id in (select order_id from order_items where sku like $1)`, [`T-${run}-%`]);
  await pool.query('delete from products where sku like $1', [`T-${run}-%`]);
  await Promise.all(apps.map((app) => app.close()));
  await Promise.all([redis.quit(), pool.end()]);
});

test('añadir, cambiar, quitar y vaciar', async () => {
  const h = guest();
  await add(h, A, 2);
  let { body } = await add(h, B, 1);
  assert.equal(body.totalCents, 2250);
  assert.equal(body.itemCount, 3);
  ({ body } = await call('PUT', `/v1/cart/items/${A}`, h, { quantity: 1 }));
  assert.equal(body.totalCents, 1250);
  ({ body } = await call('DELETE', `/v1/cart/items/${A}`, h));
  assert.deepEqual(quantities(body), { [B]: 1 });
  assert.equal((await call('DELETE', '/v1/cart', h)).status, 204);
  ({ body } = await call('GET', '/v1/cart', h));
  assert.deepEqual([body.items, body.revision], [[], null]);
});

test('no se pierden sumas concurrentes entre instancias', async () => {
  const h = guest();
  await Promise.all(Array.from({ length: 60 }, () => add(h, A, 1)));
  assert.deepEqual(quantities((await call('GET', '/v1/cart', h)).body), { [A]: 60 });
});

test('límites y entradas no válidas', async () => {
  const h = guest();
  assert.equal((await add(h, A, 99)).status, 200);
  assert.equal((await add(h, A, 1)).body.error, 'max_quantity');
  await add(h, B, 1);
  assert.equal((await add(h, C, 1)).body.error, 'max_lines');
  assert.equal((await add(h, 'NO-EXISTE', 1)).status, 404);
  for (const quantity of [0, -1, 1.5, '2', 100]) {
    assert.equal((await call('POST', '/v1/cart/items', h, { sku: A, quantity })).status, 400);
  }
  assert.equal((await call('POST', '/v1/cart/items', h, { sku: A, quantity: 1, priceCents: 1 })).status, 400);
});

test('identidad obligatoria y carritos aislados', async () => {
  assert.equal((await call('GET', '/v1/cart', {})).status, 401);
  assert.equal((await call('GET', '/v1/cart', { 'x-cart-id': '1' })).status, 401);
  // Un token malo no se degrada en silencio a invitado.
  assert.equal((await call('GET', '/v1/cart', { ...guest(), authorization: 'Bearer x' })).status, 401);
  const ana = await user();
  await add(ana, A, 1);
  assert.deepEqual((await call('GET', '/v1/cart', await user())).body.items, []);
  assert.equal((await checkout(guest(), 0)).status, 401);
});

test('fusión: suma, respeta límites y repetirla no duplica', async () => {
  const g = guest();
  const u = await user();
  await add(u, A, 98);
  await add(g, A, 5);
  await add(g, B, 3);
  const both = { ...g, ...u };
  const results = await Promise.all(Array.from({ length: 5 }, () => call('POST', '/v1/cart/merge', both)));
  assert.ok(results.every((r) => r.status === 200));
  assert.deepEqual(quantities((await call('GET', '/v1/cart', u)).body), { [A]: 99, [B]: 3 });
  assert.deepEqual((await call('GET', '/v1/cart', g)).body.items, []);

  // El mismo id de invitado, reutilizado tras cerrar sesión, vuelve a fusionarse.
  await add(g, B, 1);
  await add(g, C, 1);
  const again = await call('POST', '/v1/cart/merge', both);
  assert.deepEqual(quantities(again.body), { [A]: 99, [B]: 4 });
  assert.deepEqual(again.body.dropped, [C]);
});

test('fusión interrumpida: se completa al reintentar y nadie más puede llevársela', async () => {
  const guestId = randomUUID();
  const g = { 'x-cart-id': guestId };
  const store = new CartStore(redis, testLimits);
  const ana = { type: 'user', id: randomUUID() } as const;
  await add(g, A, 2);
  // Falla el borrado final, después de absorber.
  const del = redis.del;
  redis.del = (() => Promise.reject(new Error('caída'))) as unknown as typeof del;
  await assert.rejects(store.merge(guestId, ana), /caída/);
  redis.del = del;

  assert.equal((await add(g, A, 1)).body.error, 'cart_merged');
  assert.equal((await call('POST', '/v1/cart/merge', { ...g, ...(await user()) })).status, 409);
  await store.merge(guestId, ana);
  assert.deepEqual((await store.get(ana)).lines, [{ sku: A, quantity: 2 }]);
  assert.equal(await redis.exists(cartKey({ type: 'guest', id: guestId })), 0);
});

test('checkout: crea el pedido, descuenta stock y vacía el carrito', async () => {
  const u = await user();
  await add(u, A, 2);
  await add(u, B, 1);
  const before = await stock(A);
  const key = randomUUID();
  const first = await checkout(u, 2250, key);
  assert.equal(first.status, 201);
  assert.equal(first.body.totalCents, 2250);
  assert.equal(first.body.items.length, 2);
  assert.equal(await stock(A), before - 2);
  assert.deepEqual((await call('GET', '/v1/cart', u)).body.items, []);

  // El reintento devuelve el mismo pedido y no toca lo añadido después.
  await add(u, A, 5);
  const retry = await checkout(u, 2250, key);
  assert.deepEqual([retry.status, retry.body.id], [200, first.body.id]);
  assert.deepEqual(quantities((await call('GET', '/v1/cart', u)).body), { [A]: 5 });
});

test('checkout simultáneo del mismo carrito: un solo pedido', async () => {
  for (const sameKey of [true, false]) {
    const u = await user();
    await add(u, B, 1);
    const before = await stock(B);
    const key = randomUUID();
    const results = await Promise.all(
      Array.from({ length: 8 }, () => checkout(u, 250, sameKey ? key : randomUUID())),
    );
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    // Con otra clave, quien llega tarde encuentra el carrito ya vacío.
    assert.ok(results.every((r) => r.status < 300 || (!sameKey && r.body.error === 'cart_empty')));
    assert.equal(await stock(B), before - 1);
  }
});

test('nunca se vende más stock del que hay', async () => {
  const users = await Promise.all(Array.from({ length: 12 }, () => user()));
  await Promise.all(users.map((u) => add(u, SCARCE, 1)));
  const results = await Promise.all(users.map((u) => checkout(u, 500)));
  assert.equal(results.filter((r) => r.status === 201).length, 5);
  assert.equal(results.filter((r) => r.body.error === 'out_of_stock').length, 7);
  assert.equal(await stock(SCARCE), 0);
});

test('checkout: rechaza un total distinto y conserva el carrito', async () => {
  const u = await user();
  await add(u, A, 1);
  const before = await stock(A);
  const res = await checkout(u, 999);
  assert.deepEqual([res.status, res.body.error, res.body.details.totalCents], [409, 'total_changed', 1000]);
  assert.equal(await stock(A), before);
  assert.equal((await checkout(u, 1000)).status, 201);
  assert.equal((await checkout(u, 0)).body.error, 'cart_empty');
});

test('lo añadido durante el checkout se conserva', async () => {
  const store = new CartStore(redis, testLimits);
  const ana = { type: 'user', id: randomUUID() } as const;
  await store.add(ana, A, 3);
  await store.add(ana, B, 1);
  const order = randomUUID();
  const bought = [{ sku: A, quantity: 2 }, { sku: B, quantity: 1 }];
  await store.settle(ana, order, bought);
  await store.settle(ana, order, bought);
  assert.deepEqual((await store.get(ana)).lines, [{ sku: A, quantity: 1 }]);
});

test('los carritos caducan', async () => {
  const id = randomUUID();
  await add({ 'x-cart-id': id }, A, 1);
  const ttl = await redis.ttl(cartKey({ type: 'guest', id }));
  assert.ok(ttl > 0 && ttl <= limits.guestTtlSeconds);
});

test('caché del catálogo: agrupa consultas, no guarda fallos y está acotada', async () => {
  let calls = 0;
  let fail = true;
  const source = {
    async getMany(skus: string[]) {
      calls++;
      if (fail) throw new Error('bd caída');
      return new Map<string, Product>(skus.map((sku) => [sku, { sku, name: sku, priceCents: 1, stock: 1 }]));
    },
  };
  const cache = new CachedCatalog(source, 60_000, 2);
  await assert.rejects(cache.getMany(['x']));
  fail = false;
  calls = 0;
  await Promise.all(Array.from({ length: 100 }, () => cache.getMany(['x'])));
  assert.equal(calls, 1);
  // Más productos que huecos: la respuesta sigue siendo completa.
  assert.equal((await cache.getMany(['x', 'y', 'z', 'w'])).size, 4);
});
