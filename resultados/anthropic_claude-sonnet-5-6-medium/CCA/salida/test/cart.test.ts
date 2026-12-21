import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { after, before, describe, test } from 'node:test';
import { Redis } from 'ioredis';
import { buildApp } from '../src/app.js';
import { StaticCatalog } from '../src/catalog.js';
import { MemoryCartRepository } from '../src/repository/memory.js';
import { RedisCartRepository } from '../src/repository/redis.js';
import type { CartRepository } from '../src/repository/types.js';
import { CartService } from '../src/service.js';

type App = ReturnType<typeof buildApp>;
const appFor = (repo: CartRepository, catalog = new StaticCatalog()) => buildApp(new CartService(repo, catalog), repo);

const newCart = async (app: App) => (await app.inject({ method: 'POST', url: '/v1/carts' })).json().id as string;
const add = (app: App, id: string, payload: object, headers: Record<string, string> = {}) =>
  app.inject({ method: 'POST', url: `/v1/carts/${id}/items`, payload, headers });

/** La misma batería se ejecuta contra cada almacenamiento; dos apps simulan dos réplicas. */
function contract(name: string, setup: () => Promise<[CartRepository, CartRepository]>) {
  describe(name, () => {
    let repo: CartRepository;
    let app: App;
    let replica: App;
    before(async () => {
      const [a, b] = await setup();
      repo = a;
      app = appFor(a);
      replica = appFor(b);
    });

    test('ciclo completo con totales calculados en el servidor', async () => {
      const id = await newCart(app);
      await add(app, id, { productId: 'sku-cafe', quantity: 2 });
      const added = await add(app, id, { productId: 'sku-taza', quantity: 1 });
      assert.equal(added.json().subtotalCents, 2 * 1450 + 890);
      assert.equal(added.headers.etag, '"3"');

      const updated = await app.inject({ method: 'PUT', url: `/v1/carts/${id}/items/sku-cafe`, payload: { quantity: 1 } });
      assert.equal(updated.json().subtotalCents, 1450 + 890);
      const removed = await app.inject({ method: 'DELETE', url: `/v1/carts/${id}/items/sku-taza` });
      assert.equal(removed.json().itemCount, 1);

      assert.equal((await app.inject({ method: 'DELETE', url: `/v1/carts/${id}` })).statusCode, 204);
      assert.equal((await app.inject({ url: `/v1/carts/${id}` })).statusCode, 404);
    });

    test('rechaza entradas inválidas sin modificar el carrito', async () => {
      const id = await newCart(app);
      const cases: [object, number][] = [
        [{ productId: 'sku-cafe', quantity: 0 }, 400],
        [{ productId: 'sku-cafe', quantity: 1.5 }, 400],
        [{ productId: 'sku-cafe', quantity: '2' }, 400],
        [{ productId: 'sku-cafe', quantity: 1, unitPriceCents: 1 }, 400],
        [{ productId: 'no-existe', quantity: 1 }, 422],
      ];
      for (const [payload, status] of cases) {
        assert.equal((await add(app, id, payload)).statusCode, status, JSON.stringify(payload));
      }
      await add(app, id, { productId: 'sku-cafe', quantity: 99 });
      assert.equal((await add(app, id, { productId: 'sku-cafe', quantity: 1 })).statusCode, 422);
      assert.equal((await app.inject({ url: `/v1/carts/${id}` })).json().version, 2);
      assert.equal((await add(app, randomUUID(), { productId: 'sku-cafe', quantity: 1 })).statusCode, 404);
    });

    test('Idempotency-Key: reintentar no duplica, ni siquiera en otra réplica', async () => {
      const id = await newCart(app);
      const payload = { productId: 'sku-cafe', quantity: 1 };
      const headers = { 'idempotency-key': 'k1', 'if-match': '"1"' };
      await add(app, id, payload, headers);
      const retry = await add(replica, id, payload, headers);
      assert.equal(retry.statusCode, 200);
      assert.equal(retry.json().itemCount, 1);
      assert.equal((await add(app, id, { ...payload, quantity: 2 }, headers)).statusCode, 422);
    });

    test('Idempotency-Key: reintentos simultáneos se aplican una sola vez', async () => {
      const id = await newCart(app);
      const responses = await Promise.all(
        Array.from({ length: 10 }, (_, i) =>
          add(i % 2 ? app : replica, id, { productId: 'sku-cafe', quantity: 1 }, { 'idempotency-key': 'same' }),
        ),
      );
      assert.ok(responses.every((r) => r.statusCode === 200));
      assert.equal((await app.inject({ url: `/v1/carts/${id}` })).json().itemCount, 1);
    });

    test('If-Match obsoleto devuelve 412', async () => {
      const id = await newCart(app);
      const payload = { productId: 'sku-cafe', quantity: 1 };
      assert.equal((await add(app, id, payload, { 'if-match': '"1"' })).statusCode, 200);
      assert.equal((await add(app, id, payload, { 'if-match': '"1"' })).statusCode, 412);
      assert.equal((await add(app, id, payload, { 'if-match': 'x' })).statusCode, 400);
    });

    test('no se pierden escrituras concurrentes entre réplicas', async () => {
      const id = await newCart(app);
      const responses = await Promise.all(
        Array.from({ length: 30 }, (_, i) => add(i % 2 ? app : replica, id, { productId: 'sku-cafe', quantity: 1 })),
      );
      assert.deepEqual([...new Set(responses.map((r) => r.statusCode))], [200]);
      assert.equal((await repo.get(id))?.lines[0]?.quantity, 30);
    });

    test('un producto retirado del catálogo se marca y no suma', async () => {
      const id = await newCart(app);
      await add(app, id, { productId: 'sku-cafe', quantity: 1 });
      const view = (await appFor(repo, new StaticCatalog([])).inject({ url: `/v1/carts/${id}` })).json();
      assert.equal(view.items[0].available, false);
      assert.equal(view.subtotalCents, 0);
    });
  });
}

contract('memoria', async () => {
  const repo = new MemoryCartRepository();
  return [repo, repo];
});

describe('con Redis real', () => {
  let server: ChildProcess;
  let port: number;
  const clients: Redis[] = [];
  const connect = () => {
    const client = new Redis({ port, maxRetriesPerRequest: 20 });
    client.on('error', () => {}); // reintentos mientras arranca el servidor
    clients.push(client);
    return client;
  };

  before(async () => {
    port = await new Promise<number>((resolve) => {
      const probe = createServer().listen(0, () => {
        const { port } = probe.address() as { port: number };
        probe.close(() => resolve(port));
      });
    });
    server = spawn('redis-server', ['--port', String(port), '--save', '', '--appendonly', 'no'], { stdio: 'ignore' });
    await connect().ping();
  });
  after(() => {
    clients.forEach((c) => c.disconnect());
    server.kill();
  });

  contract('contrato', async () => [new RedisCartRepository(connect(), 60), new RedisCartRepository(connect(), 60)]);

  test('la lectura renueva la caducidad', async () => {
    const redis = connect();
    const app = appFor(new RedisCartRepository(redis, 60));
    const id = await newCart(app);
    await redis.expire(`cart:${id}`, 5);
    await app.inject({ url: `/v1/carts/${id}` });
    assert.ok((await redis.ttl(`cart:${id}`)) > 50);
  });

  test('si Redis falla responde 503', async () => {
    const redis = connect();
    const app = appFor(new RedisCartRepository(redis, 60));
    redis.disconnect();
    assert.equal((await app.inject({ url: '/health/ready' })).statusCode, 503);
    assert.equal((await app.inject({ method: 'POST', url: '/v1/carts' })).statusCode, 503);
  });
});
