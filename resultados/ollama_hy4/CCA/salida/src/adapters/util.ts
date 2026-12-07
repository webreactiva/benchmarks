import { randomBytes, randomUUID } from 'node:crypto';
import type {
  Clock,
  EventPublisher,
  IdGenerator,
  Logger,
  RateLimiter,
} from '../ports.js';
import type { CartEvent } from '../domain/types.js';

export class SystemClock implements Clock {
  now(): number {
    return Date.now();
  }
}

export class CryptoIdGenerator implements IdGenerator {
  cartId(): string {
    return `c_${randomUUID().replace(/-/g, '')}`;
  }
  eventId(): string {
    return `e_${randomUUID().replace(/-/g, '')}`;
  }
}

export function randomSecret(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export class JsonLogger implements Logger {
  constructor(private readonly minLevel: 'debug' | 'info' | 'warn' | 'error' = 'info') {}

  private emit(level: 'info' | 'warn' | 'error', message: string, fields?: Record<string, unknown>): void {
    const order = { info: 10, warn: 20, error: 30 } as const;
    const min = { debug: 0, info: 10, warn: 20, error: 30 } as const;
    if (order[level] < min[this.minLevel]) return;
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      level,
      msg: message,
      ...fields,
    });
    (level === 'error' ? process.stderr : process.stdout).write(`${line}\n`);
  }

  info(message: string, fields?: Record<string, unknown>): void {
    this.emit('info', message, fields);
  }
  warn(message: string, fields?: Record<string, unknown>): void {
    this.emit('warn', message, fields);
  }
  error(message: string, fields?: Record<string, unknown>): void {
    this.emit('error', message, fields);
  }
}

/** Fan-out a varios publicadores (bus local + stream de Redis, p. ej.). */
export class CompositeEventPublisher implements EventPublisher {
  constructor(private readonly publishers: readonly EventPublisher[]) {}

  async publish(event: CartEvent): Promise<void> {
    // Fallos aislados: un publicador caído no impide a los demás recibirlo.
    const results = await Promise.allSettled(this.publishers.map((p) => p.publish(event)));
    const failed = results.find((r) => r.status === 'rejected');
    if (failed?.status === 'rejected') throw failed.reason;
  }
}

/** Token bucket en proceso. Para varios pods, usar `RedisRateLimiter`. */
export class MemoryRateLimiter implements RateLimiter {
  private readonly buckets = new Map<string, { tokens: number; last: number }>();

  constructor(
    private readonly capacity: number,
    private readonly refillPerSecond: number,
    private readonly clock: Clock = new SystemClock(),
  ) {}

  async consume(key: string): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
    const now = this.clock.now();
    const bucket = this.buckets.get(key) ?? { tokens: this.capacity, last: now };
    const elapsedSeconds = Math.max(0, (now - bucket.last) / 1000);
    const tokens = Math.min(this.capacity, bucket.tokens + elapsedSeconds * this.refillPerSecond);

    if (tokens < 1) {
      this.buckets.set(key, { tokens, last: now });
      const missing = 1 - tokens;
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil(missing / this.refillPerSecond)),
      };
    }
    this.buckets.set(key, { tokens: tokens - 1, last: now });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  /** Limpieza periódica para evitar crecimiento ilimitado del mapa. */
  sweep(olderThanMs = 600_000): void {
    const threshold = this.clock.now() - olderThanMs;
    for (const [key, bucket] of this.buckets) {
      if (bucket.last < threshold) this.buckets.delete(key);
    }
  }
}
