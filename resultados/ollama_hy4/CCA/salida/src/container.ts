import type { Redis } from 'ioredis';
import type { Config } from './config.js';
import type {
  CartStore,
  Catalog,
  Clock,
  EventBus,
  EventPublisher,
  IdGenerator,
  IdempotencyStore,
  Logger,
  RateLimiter,
  TokenService,
} from './ports.js';
import { CartService } from './application/cart-service.js';
import { CachedCatalog, demoCatalog } from './adapters/catalog.js';
import {
  InMemoryEventBus,
  MemoryCartStore,
  MemoryIdempotencyStore,
} from './adapters/memory.js';
import {
  createRedisClient,
  RedisCartStore,
  RedisIdempotencyStore,
  RedisRateLimiter,
  RedisStreamEventPublisher,
} from './adapters/redis.js';
import {
  CompositeEventPublisher,
  CryptoIdGenerator,
  JsonLogger,
  MemoryRateLimiter,
  SystemClock,
} from './adapters/util.js';
import { HmacTokenService } from './adapters/tokens.js';

/** Puntos de inyección para tests: cualquier adaptador se puede sustituir. */
export interface WireOverrides {
  readonly clock?: Clock;
  readonly ids?: IdGenerator;
  readonly logger?: Logger;
  readonly tokens?: TokenService;
  readonly catalog?: Catalog;
  readonly store?: CartStore;
  readonly idempotency?: IdempotencyStore;
  readonly rateLimiter?: RateLimiter;
  readonly localBus?: EventBus;
  readonly redisClient?: Redis;
}

export interface Wiring {
  readonly config: Config;
  readonly clock: Clock;
  readonly tokens: TokenService;
  readonly store: CartStore;
  readonly catalog: Catalog;
  readonly idempotency: IdempotencyStore;
  readonly events: EventPublisher;
  readonly localBus: EventBus;
  readonly rateLimiter: RateLimiter;
  readonly logger: Logger;
  readonly service: CartService;
  readonly redis: Redis | null;
  close(): Promise<void>;
}

/**
 * Composición raíz. Aquí es donde se elige la infraestructura; el dominio y la
 * aplicación no saben si hay Redis, memoria o un cluster detrás.
 */
export async function wire(config: Config, overrides: WireOverrides = {}): Promise<Wiring> {
  const clock = overrides.clock ?? new SystemClock();
  const logger =
    overrides.logger ?? new JsonLogger(config.nodeEnv === 'production' ? 'info' : 'warn');
  const ids = overrides.ids ?? new CryptoIdGenerator();
  const tokens = overrides.tokens ?? new HmacTokenService(config.authSecret, clock);
  const catalog = overrides.catalog ?? new CachedCatalog(demoCatalog(), clock, 30_000);
  const localBus = overrides.localBus ?? new InMemoryEventBus((error) =>
    logger.error('Error en consumidor de eventos', { error: String(error) }),
  );

  let redis: Redis | null = null;
  let store: CartStore;
  let idempotency: IdempotencyStore;
  let rateLimiter: RateLimiter;
  let events: EventPublisher = localBus;
  let sweepTimer: NodeJS.Timeout | null = null;

  if (config.store === 'redis') {
    redis = overrides.redisClient ?? createRedisClient(config.redisUrl);
    await redis.ping();
    const now = () => clock.now();
    store = overrides.store ?? new RedisCartStore(redis, config.redisKeyPrefix, now);
    idempotency =
      overrides.idempotency ?? new RedisIdempotencyStore(redis, config.redisKeyPrefix);
    rateLimiter =
      overrides.rateLimiter ??
      new RedisRateLimiter(
        redis,
        config.redisKeyPrefix,
        config.rateLimit.capacity,
        config.rateLimit.refillPerSecond,
        now,
      );
    const stream = new RedisStreamEventPublisher(redis, `${config.redisKeyPrefix}events`);
    events = new CompositeEventPublisher([stream, localBus]);
  } else {
    store = overrides.store ?? new MemoryCartStore(clock);
    idempotency = overrides.idempotency ?? new MemoryIdempotencyStore(clock);
    rateLimiter =
      overrides.rateLimiter ??
      new MemoryRateLimiter(
        config.rateLimit.capacity,
        config.rateLimit.refillPerSecond,
        clock,
      );
    if (rateLimiter instanceof MemoryRateLimiter) {
      // Evita que el mapa de cubos crezca sin límite en modo monoproceso.
      const memoryLimiter = rateLimiter;
      sweepTimer = setInterval(() => memoryLimiter.sweep(), 300_000);
      sweepTimer.unref();
    }
  }

  const service = new CartService({
    store,
    catalog,
    idempotency,
    events,
    clock,
    ids,
    tokens,
    logger,
    rules: config.rules,
    idempotencyTtlMs: config.idempotencyTtlMs,
    defaultCurrency: 'EUR',
  });

  return {
    config,
    clock,
    tokens,
    store,
    catalog,
    idempotency,
    events,
    localBus,
    rateLimiter,
    logger,
    service,
    redis,
    async close(): Promise<void> {
      if (sweepTimer) clearInterval(sweepTimer);
      if (redis && !overrides.redisClient) await redis.quit();
    },
  };
}
