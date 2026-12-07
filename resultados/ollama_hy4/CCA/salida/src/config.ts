import { z } from 'zod';
import type { CartRules } from './domain/cart.js';
import { DEFAULT_CART_RULES } from './domain/cart.js';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default('0.0.0.0'),
  /** `memory` (una réplica / tests) o `redis` (varias réplicas). */
  STORE: z.enum(['memory', 'redis']).default('memory'),
  REDIS_URL: z.string().default('redis://127.0.0.1:6379'),
  REDIS_KEY_PREFIX: z.string().default('cart:'),
  /** Secreto HMAC para los tokens de usuario. En producción: gestor de secretos. */
  AUTH_SECRET: z.string().min(16).default('dev-only-secret-change-me-please-32'),
  IDEMPOTENCY_TTL_MS: z.coerce.number().int().positive().default(86_400_000),
  RATE_LIMIT_CAPACITY: z.coerce.number().int().positive().default(120),
  RATE_LIMIT_REFILL_PER_SEC: z.coerce.number().positive().default(20),
  MAX_LINES: z.coerce.number().int().positive().default(DEFAULT_CART_RULES.maxLines),
  MAX_QUANTITY_PER_LINE: z.coerce
    .number()
    .int()
    .positive()
    .default(DEFAULT_CART_RULES.maxQuantityPerLine),
  CART_TTL_MS: z.coerce.number().int().positive().default(DEFAULT_CART_RULES.ttlMs),
  FREE_SHIPPING_THRESHOLD_MINOR: z.coerce
    .number()
    .int()
    .nonnegative()
    .default(DEFAULT_CART_RULES.freeShippingThresholdMinor),
  SHIPPING_FLAT_MINOR: z.coerce
    .number()
    .int()
    .nonnegative()
    .default(DEFAULT_CART_RULES.shippingFlatMinor),
  MAX_CAS_RETRIES: z.coerce.number().int().positive().default(DEFAULT_CART_RULES.maxCasRetries),
  SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
});

export interface Config {
  readonly nodeEnv: 'development' | 'test' | 'production';
  readonly port: number;
  readonly host: string;
  readonly store: 'memory' | 'redis';
  readonly redisUrl: string;
  readonly redisKeyPrefix: string;
  readonly authSecret: string;
  readonly idempotencyTtlMs: number;
  readonly rateLimit: { readonly capacity: number; readonly refillPerSecond: number };
  readonly rules: CartRules;
  readonly shutdownTimeoutMs: number;
}

export function loadConfig(source: NodeJS.ProcessEnv = process.env): Config {
  const e = envSchema.parse(source);
  const rules: CartRules = {
    maxLines: e.MAX_LINES,
    maxQuantityPerLine: e.MAX_QUANTITY_PER_LINE,
    ttlMs: e.CART_TTL_MS,
    freeShippingThresholdMinor: e.FREE_SHIPPING_THRESHOLD_MINOR,
    shippingFlatMinor: e.SHIPPING_FLAT_MINOR,
    maxCasRetries: e.MAX_CAS_RETRIES,
  };
  return {
    nodeEnv: e.NODE_ENV,
    port: e.PORT,
    host: e.HOST,
    store: e.STORE,
    redisUrl: e.REDIS_URL,
    redisKeyPrefix: e.REDIS_KEY_PREFIX,
    authSecret: e.AUTH_SECRET,
    idempotencyTtlMs: e.IDEMPOTENCY_TTL_MS,
    rateLimit: { capacity: e.RATE_LIMIT_CAPACITY, refillPerSecond: e.RATE_LIMIT_REFILL_PER_SEC },
    rules,
    shutdownTimeoutMs: e.SHUTDOWN_TIMEOUT_MS,
  };
}
