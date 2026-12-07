import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Redis } from 'ioredis';
import { loadConfig } from '../src/config.js';
import { createCart, DEFAULT_CART_RULES } from '../src/domain/cart.js';
import { RedisCartStore, RedisIdempotencyStore, RedisRateLimiter } from '../src/adapters/redis.js';
import { HmacTokenService } from '../src/adapters/tokens.js';
import { wire } from '../src/container.js';
import { demoCatalog } from '../src/adapters/catalog.js';
import type { Caller } from '../src/application/cart-service.js';
import { FakeClock, SilentLogger } from './helpers.js';

const url = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379';
const prefix = `test:${randomUUID().slice(0, 8)}:`;

let probe: Redis | null = null;
let available = false;
try {
  probe = new Redis(url, {
    lazyConnect: true,
    connectTimeout: 800,
    maxRetriesPerRequest: 1,
    retryStrategy: () => null,
  });
  await Promise.race([
    (async () => {
      await probe!.connect();
      await probe!.ping();
    })(),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 1_500)),
  ]);
  available = true;
} catch {
  available = false;
}
await probe?.quit().catch(() => undefined);

const skip = available ? false : 'Redis no disponible (arranca redis-server o define REDIS_URL)';
const client = available ? new Redis(url) : null;

after(async () => {
  if (!client) return;
  const keys = await client.keys(`${prefix}*`);
  if (keys.length) await client.del(...keys);
  await client.quit();
});

test('Redis: CAS detecta conflictos de versión y es atómico', { skip }, async () => {
  const store = new RedisCartStore(client!, prefix, () => Date.now());
  const now = Date.now();
  const base = createCart({
    id: `c_${randomUUID()}`,
    owner: { kind: 'guest', guestId: 'g' },
    currency: 'EUR',
    guestSecretHash: null,
    now,
    rules: DEFAULT_CART_RULES,
  });
  const { cart, created } = await store.getOrCreate(base);
  assert.equal(created, true);
  assert.equal((await store.getOrCreate(base)).created, false, 'getOrCreate es idempotente');

  const winner = { ...cart, version: 2 };
  await store.compareAndSwap(winner, 1);
  assert.equal((await store.get(cart.id))?.version, 2);

  await assert.rejects(
    () => store.compareAndSwap({ ...cart, version: 3 }, 1),
    /cambió concurrentemente/,
  );
  assert.equal((await store.get(cart.id))?.version, 2, 'el perdedor no sobrescribe');
  const ghost = { ...cart, id: `c_${randomUUID()}` };
  await assert.rejects(
    () => store.compareAndSwap(ghost, 1),
    /CART_NOT_FOUND|no encontrado/,
  );
});

test('Redis: CAS doble fusiona y borra el origen en una sola operación', { skip }, async () => {
  const store = new RedisCartStore(client!, prefix, () => Date.now());
  const now = Date.now();
  const make = (id: string) =>
    createCart({
      id,
      owner: { kind: 'guest', guestId: 'g' },
      currency: 'EUR',
      guestSecretHash: null,
      now,
      rules: DEFAULT_CART_RULES,
    });
  const dest = make(`c_${randomUUID()}`);
  const source = make(`c_${randomUUID()}`);
  await store.getOrCreate(dest);
  await store.getOrCreate(source);

  await store.compareAndSwapPair({ ...dest, version: 2 }, 1, source.id, 1);
  assert.equal((await store.get(dest.id))?.version, 2);
  assert.equal(await store.get(source.id), null);

  await assert.rejects(
    () => store.compareAndSwapPair(dest, 1, source.id, 1),
    /CART_NOT_FOUND|no encontrado/,
  );
});

test('Redis: TTL expira carritos abandonados sin limpieza manual', { skip }, async () => {
  const store = new RedisCartStore(client!, prefix, () => Date.now());
  const expired = {
    ...createCart({
      id: `c_${randomUUID()}`,
      owner: { kind: 'guest', guestId: 'g' },
      currency: 'EUR',
      guestSecretHash: null,
      now: Date.now(),
      rules: DEFAULT_CART_RULES,
    }),
    expiresAt: Date.now() - 1,
  };
  await store.getOrCreate(expired);
  assert.equal(await store.get(expired.id), null);
});

test('Redis: idempotencia distribuida con replay y detección de payload distinto', { skip }, async () => {
  const idem = new RedisIdempotencyStore(client!, prefix);
  const key = `k_${randomUUID()}`;
  assert.deepEqual(await idem.acquire(key, 'hash-a', 60_000), { kind: 'acquired' });
  await assert.rejects(() => idem.acquire(key, 'hash-b', 60_000), /otro payload/);
  await idem.complete(key, { status: 200, body: { ok: true } }, 60_000);
  const replay = await idem.acquire(key, 'hash-a', 60_000);
  assert.equal(replay.kind, 'replay');
  if (replay.kind === 'replay') assert.deepEqual(replay.response.body, { ok: true });
});

test('Redis: rate limiter compartido entre procesos', { skip }, async () => {
  const limiter = new RedisRateLimiter(client!, prefix, 2, 0.001, () => Date.now());
  const key = `rl_${randomUUID()}`;
  assert.equal((await limiter.consume(key)).allowed, true);
  assert.equal((await limiter.consume(key)).allowed, true);
  assert.equal((await limiter.consume(key)).allowed, false);
});

test('Redis: dos réplicas concurrentes sobre el mismo carrito no pierden escrituras', { skip }, async () => {
  const config = {
    ...loadConfig({ NODE_ENV: 'test', STORE: 'redis', REDIS_KEY_PREFIX: prefix }),
    store: 'redis' as const,
    redisUrl: url,
    redisKeyPrefix: prefix,
    rateLimit: { capacity: 100_000, refillPerSecond: 10_000 },
    rules: { ...DEFAULT_CART_RULES, maxCasRetries: 100 },
  };
  const clock = new FakeClock(Date.now());
  const logger = new SilentLogger();
  const tokens = new HmacTokenService('test-secret-for-redis-1234567890', clock);

  const w1 = await wire(config, { redisClient: client!, clock, logger, tokens, catalog: demoCatalog() });
  const w2 = await wire(config, {
    redisClient: client!,
    clock,
    logger,
    tokens,
    catalog: demoCatalog(),
    store: w1.store,
    idempotency: w1.idempotency,
  });

  const { view, cartToken } = await w1.service.createGuestCart();
  const caller: Caller = { kind: 'guest', secret: cartToken };
  const writes = Array.from({ length: 20 }, (_, i) =>
    (i % 2 === 0 ? w1 : w2).service.addItem(view.id, caller, { sku: 'SKU-MUG', quantity: 1 }),
  );
  const results = await Promise.allSettled(writes);
  assert.ok(
    results.every((r) => r.status === 'fulfilled'),
    JSON.stringify(results.filter((r) => r.status === 'rejected')),
  );
  const final = await w2.service.getCart(view.id, caller);
  assert.equal(final.items[0]?.quantity, 20);
  assert.equal(final.version, 21);
  await w1.close();
  await w2.close();
});
