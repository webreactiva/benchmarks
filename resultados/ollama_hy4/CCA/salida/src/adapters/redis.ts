import { Redis } from 'ioredis';
import type {
  AcquireResult,
  CartStore,
  EventPublisher,
  IdempotencyStore,
  RateLimiter,
  StoredResponse,
} from '../ports.js';
import type { Cart, CartEvent } from '../domain/types.js';
import {
  CartExpiredError,
  DomainError,
  IdempotencyConflictError,
  NotFoundError,
  VersionConflictError,
} from '../domain/errors.js';

/**
 * Adaptador Redis. Toda mutación se ejecuta en un script Lua: LECTURA +
 * COMPROBACIÓN DE VERSIÓN + ESCRITURA son una única operación atómica en el
 * servidor. Así N réplicas del servicio pueden escribir el mismo carrito a la
 * vez sin perder actualizaciones y SIN locks distribuidos.
 *
 * Claves: `<prefijo>cart:{<cartId>}`; el hash tag `{<cartId>}` garantiza que
 * todas las claves de un carrito vivan en el mismo slot de Redis Cluster.
 */

const LUA_GET_OR_CREATE = `
local existing = redis.call('GET', KEYS[1])
if existing then return { existing, 0 } end
redis.call('SET', KEYS[1], ARGV[1])
redis.call('PEXPIREAT', KEYS[1], ARGV[2])
return { ARGV[1], 1 }
`;

const LUA_CAS = `
local raw = redis.call('GET', KEYS[1])
if not raw then return { 0, 'NOT_FOUND' } end
local ok, stored = pcall(cjson.decode, raw)
if not ok then return { 0, 'CORRUPT' } end
if tonumber(stored.version) ~= tonumber(ARGV[2]) then return { 0, 'CONFLICT' } end
if tonumber(stored.expiresAt) <= tonumber(ARGV[3]) then return { 0, 'EXPIRED' } end
redis.call('SET', KEYS[1], ARGV[1])
redis.call('PEXPIREAT', KEYS[1], ARGV[4])
return { 1, '' }
`;

const LUA_CAS_PAIR = `
local d = redis.call('GET', KEYS[1])
local s = redis.call('GET', KEYS[2])
if not d or not s then return { 0, 'NOT_FOUND' } end
local okd, dd = pcall(cjson.decode, d)
local oks, ss = pcall(cjson.decode, s)
if not okd or not oks then return { 0, 'CORRUPT' } end
if tonumber(dd.version) ~= tonumber(ARGV[2]) or tonumber(ss.version) ~= tonumber(ARGV[3]) then
  return { 0, 'CONFLICT' }
end
if tonumber(dd.expiresAt) <= tonumber(ARGV[4]) or tonumber(ss.expiresAt) <= tonumber(ARGV[4]) then
  return { 0, 'EXPIRED' }
end
redis.call('SET', KEYS[1], ARGV[1])
redis.call('PEXPIREAT', KEYS[1], ARGV[5])
redis.call('DEL', KEYS[2])
return { 1, '' }
`;

const LUA_TOUCH = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 0 end
local ok, obj = pcall(cjson.decode, raw)
if not ok then return 0 end
obj.expiresAt = tonumber(ARGV[1])
redis.call('SET', KEYS[1], cjson.encode(obj))
redis.call('PEXPIREAT', KEYS[1], ARGV[1])
return 1
`;

const LUA_IDEMPOTENCY_ACQUIRE = `
local raw = redis.call('GET', KEYS[1])
if raw then
  local ok, obj = pcall(cjson.decode, raw)
  if not ok then return { 0, 'CORRUPT' } end
  if obj.hash ~= ARGV[1] then return { 0, 'HASH_MISMATCH' } end
  if obj.state == 'completed' then return { 2, obj.responseJson } end
  return { 0, 'IN_PROGRESS' }
end
local record = cjson.encode({ hash = ARGV[1], state = 'in_progress', responseJson = cjson.null })
redis.call('SET', KEYS[1], record, 'PX', ARGV[2])
return { 1, '' }
`;

const LUA_IDEMPOTENCY_COMPLETE = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 0 end
local ok, obj = pcall(cjson.decode, raw)
if not ok or obj.state ~= 'in_progress' then return 0 end
obj.state = 'completed'
obj.responseJson = ARGV[1]
redis.call('SET', KEYS[1], cjson.encode(obj), 'PX', ARGV[2])
return 1
`;

const LUA_IDEMPOTENCY_RELEASE = `
local raw = redis.call('GET', KEYS[1])
if not raw then return 0 end
local ok, obj = pcall(cjson.decode, raw)
if ok and obj.state == 'in_progress' then return redis.call('DEL', KEYS[1]) end
return 0
`;

const LUA_RATE_LIMIT = `
local values = redis.call('HMGET', KEYS[1], 'tokens', 'last')
local tokens = tonumber(values[1]) or tonumber(ARGV[1])
local last = tonumber(values[2]) or tonumber(ARGV[3])
local now = tonumber(ARGV[3])
local elapsed = math.max(0, now - last) / 1000
tokens = math.min(tonumber(ARGV[1]), tokens + elapsed * tonumber(ARGV[2]))
local allowed = 0
if tokens >= 1 then tokens = tokens - 1; allowed = 1 end
redis.call('HMSET', KEYS[1], 'tokens', tokens, 'last', now)
redis.call('PEXPIRE', KEYS[1], 600000)
return { allowed, tokens }
`;

function asLuaArray(result: unknown): unknown[] {
  if (!Array.isArray(result)) throw new DomainError('STORE_ERROR', 'Respuesta Lua inesperada', 500);
  return result as unknown[];
}

function parseCart(raw: unknown, cartId: string): Cart | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'string') throw new DomainError('STORE_ERROR', 'Estado de carrito corrupto', 500);
  try {
    return JSON.parse(raw) as Cart;
  } catch {
    throw new DomainError('STORE_ERROR', `Estado de carrito corrupto: ${cartId}`, 500);
  }
}

export function createRedisClient(url: string): Redis {
  return new Redis(url, {
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    lazyConnect: false,
    retryStrategy: (times: number) => Math.min(times * 200, 2_000),
  });
}

export class RedisCartStore implements CartStore {
  constructor(
    private readonly client: Redis,
    private readonly prefix: string,
    private readonly now: () => number,
  ) {}

  private key(cartId: string): string {
    return `${this.prefix}cart:{${cartId}}`;
  }

  async get(cartId: string): Promise<Cart | null> {
    // La expiración la garantiza el propio TTL de Redis (PEXPIREAT); no hay
    // que comparar fechas en el cliente, evitando condiciones de carrera.
    const raw = await this.client.get(this.key(cartId));
    return parseCart(raw, cartId);
  }

  async getOrCreate(candidate: Cart): Promise<{ cart: Cart; created: boolean }> {
    const result = asLuaArray(
      await this.client.eval(
        LUA_GET_OR_CREATE,
        1,
        this.key(candidate.id),
        JSON.stringify(candidate),
        String(candidate.expiresAt),
      ),
    );
    return { cart: parseCart(result[0], candidate.id)!, created: Number(result[1]) === 1 };
  }

  async compareAndSwap(cart: Cart, expectedVersion: number): Promise<void> {
    const result = asLuaArray(
      await this.client.eval(
        LUA_CAS,
        1,
        this.key(cart.id),
        JSON.stringify(cart),
        String(expectedVersion),
        String(this.now()),
        String(cart.expiresAt),
      ),
    );
    this.assertWriteResult(result);
  }

  /**
   * NOTA de despliegue: este script toca DOS claves. En Redis Cluster ambas
   * deben estar en el mismo slot (usar un prefijo con hash tag compartido, p.
   * ej. `app:{carts}:`). En Redis standalone / con sharding por cliente es
   * totalmente atómico. Ver README: "Estrategia de escalado".
   */
  async compareAndSwapPair(
    destination: Cart,
    destinationExpectedVersion: number,
    sourceId: string,
    sourceExpectedVersion: number,
  ): Promise<void> {
    const result = asLuaArray(
      await this.client.eval(
        LUA_CAS_PAIR,
        2,
        this.key(destination.id),
        this.key(sourceId),
        JSON.stringify(destination),
        String(destinationExpectedVersion),
        String(sourceExpectedVersion),
        String(this.now()),
        String(destination.expiresAt),
      ),
    );
    this.assertWriteResult(result);
  }

  private assertWriteResult(result: unknown[]): void {
    if (Number(result[0]) === 1) return;
    const reason = String(result[1] ?? 'UNKNOWN');
    if (reason === 'NOT_FOUND') throw new NotFoundError();
    if (reason === 'CONFLICT') throw new VersionConflictError();
    if (reason === 'EXPIRED') throw new CartExpiredError();
    throw new DomainError('STORE_ERROR', `Fallo de escritura atómica: ${reason}`, 500);
  }

  async delete(cartId: string): Promise<void> {
    await this.client.del(this.key(cartId));
  }

  async touch(cartId: string, expiresAt: number): Promise<void> {
    await this.client.eval(LUA_TOUCH, 1, this.key(cartId), String(expiresAt));
  }

  async ping(): Promise<boolean> {
    try {
      return (await this.client.ping()) === 'PONG';
    } catch {
      return false;
    }
  }
}

export class RedisIdempotencyStore implements IdempotencyStore {
  constructor(private readonly client: Redis, private readonly prefix: string) {}

  private key(idempotencyKey: string): string {
    // Hash tag por clave: la marca y su respuesta viven en el mismo slot.
    return `${this.prefix}idem:{${idempotencyKey}}`;
  }

  async acquire(key: string, requestHash: string, ttlMs: number): Promise<AcquireResult> {
    const result = asLuaArray(
      await this.client.eval(
        LUA_IDEMPOTENCY_ACQUIRE,
        1,
        this.key(key),
        requestHash,
        String(ttlMs),
      ),
    );
    const status = Number(result[0]);
    if (status === 1) return { kind: 'acquired' };
    if (status === 2) {
      const raw = result[1];
      if (typeof raw !== 'string') {
        throw new DomainError('STORE_ERROR', 'Respuesta de idempotencia corrupta', 500);
      }
      return { kind: 'replay', response: JSON.parse(raw) as StoredResponse };
    }
    const reason = String(result[1]);
    throw new IdempotencyConflictError(
      reason === 'HASH_MISMATCH'
        ? 'La clave de idempotencia se usó con otro payload'
        : 'Petición idéntica aún en curso',
      reason === 'HASH_MISMATCH' ? 'HASH_MISMATCH' : 'IN_PROGRESS',
    );
  }

  async complete(key: string, response: StoredResponse, ttlMs: number): Promise<void> {
    await this.client.eval(
      LUA_IDEMPOTENCY_COMPLETE,
      1,
      this.key(key),
      JSON.stringify(response),
      String(ttlMs),
    );
  }

  async release(key: string): Promise<void> {
    await this.client.eval(LUA_IDEMPOTENCY_RELEASE, 1, this.key(key));
  }
}

/** Publicación a un Redis Stream: desacopla analítica/inventario del path de lectura. */
export class RedisStreamEventPublisher implements EventPublisher {
  constructor(
    private readonly client: Redis,
    private readonly streamKey: string,
    private readonly maxLen = 100_000,
  ) {}

  async publish(event: CartEvent): Promise<void> {
    await this.client.xadd(
      this.streamKey,
      'MAXLEN',
      '~',
      String(this.maxLen),
      '*',
      'eventId',
      event.eventId,
      'type',
      event.type,
      'cartId',
      event.cartId,
      'occurredAt',
      String(event.occurredAt),
      'data',
      JSON.stringify(event),
    );
  }
}

/** Token bucket distribuido: todos los pods comparten el mismo límite. */
export class RedisRateLimiter implements RateLimiter {
  constructor(
    private readonly client: Redis,
    private readonly prefix: string,
    private readonly capacity: number,
    private readonly refillPerSecond: number,
    private readonly now: () => number,
  ) {}

  async consume(key: string): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
    const result = asLuaArray(
      await this.client.eval(
        LUA_RATE_LIMIT,
        1,
        `${this.prefix}rl:{${key}}`,
        String(this.capacity),
        String(this.refillPerSecond),
        String(this.now()),
      ),
    );
    const allowed = Number(result[0]) === 1;
    const tokens = Number(result[1]);
    return {
      allowed,
      retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil((1 - tokens) / this.refillPerSecond)),
    };
  }
}
