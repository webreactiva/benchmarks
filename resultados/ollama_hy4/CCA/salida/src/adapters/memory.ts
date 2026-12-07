import type {
  AcquireResult,
  CartStore,
  Clock,
  EventBus,
  EventHandler,
  IdempotencyStore,
  StoredResponse,
} from '../ports.js';
import type { Cart } from '../domain/types.js';
import {
  CartExpiredError,
  IdempotencyConflictError,
  NotFoundError,
  VersionConflictError,
} from '../domain/errors.js';

/** Cola de exclusión mutua para simular la atomicidad de los scripts Lua. */
class Mutex {
  private tail: Promise<void> = Promise.resolve();

  run<T>(fn: () => T | Promise<T>): Promise<T> {
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const previous = this.tail;
    this.tail = next;
    return (async () => {
      await previous;
      try {
        return await fn();
      } finally {
        release();
      }
    })();
  }
}

/**
 * Adaptador en memoria para desarrollo y tests. Implementa EXACTAMENTE el
 * mismo contrato (CAS, doble CAS, TTL, idempotencia) que el adaptador Redis,
 * de forma que los tests de concurrencia son válidos para ambos backends.
 */
export class MemoryCartStore implements CartStore {
  private readonly carts = new Map<string, Cart>();
  private readonly mutex = new Mutex();

  constructor(private readonly clock: Clock) {}

  async get(cartId: string): Promise<Cart | null> {
    return this.mutex.run(() => {
      const cart = this.carts.get(cartId);
      if (!cart) return null;
      if (cart.expiresAt <= this.clock.now()) {
        this.carts.delete(cartId);
        return null;
      }
      return cart;
    });
  }

  async getOrCreate(candidate: Cart): Promise<{ cart: Cart; created: boolean }> {
    return this.mutex.run(() => {
      const existing = this.carts.get(candidate.id);
      if (existing && existing.expiresAt > this.clock.now()) {
        return { cart: existing, created: false };
      }
      this.carts.set(candidate.id, candidate);
      return { cart: candidate, created: true };
    });
  }

  async compareAndSwap(cart: Cart, expectedVersion: number): Promise<void> {
    return this.mutex.run(() => {
      const stored = this.carts.get(cart.id);
      if (!stored) throw new NotFoundError();
      if (stored.expiresAt <= this.clock.now()) {
        this.carts.delete(cart.id);
        throw new CartExpiredError();
      }
      if (stored.version !== expectedVersion) throw new VersionConflictError();
      this.carts.set(cart.id, cart);
    });
  }

  async compareAndSwapPair(
    destination: Cart,
    destinationExpectedVersion: number,
    sourceId: string,
    sourceExpectedVersion: number,
  ): Promise<void> {
    return this.mutex.run(() => {
      const dest = this.carts.get(destination.id);
      const source = this.carts.get(sourceId);
      if (!dest || !source) throw new NotFoundError();
      if (dest.expiresAt <= this.clock.now() || source.expiresAt <= this.clock.now()) {
        throw new CartExpiredError();
      }
      if (dest.version !== destinationExpectedVersion || source.version !== sourceExpectedVersion) {
        throw new VersionConflictError();
      }
      this.carts.set(destination.id, destination);
      this.carts.delete(sourceId);
    });
  }

  async delete(cartId: string): Promise<void> {
    return this.mutex.run(() => {
      this.carts.delete(cartId);
    });
  }

  async touch(cartId: string, expiresAt: number): Promise<void> {
    return this.mutex.run(() => {
      const cart = this.carts.get(cartId);
      if (cart && cart.expiresAt > this.clock.now()) {
        this.carts.set(cartId, { ...cart, expiresAt });
      }
    });
  }

  async ping(): Promise<boolean> {
    return true;
  }

  /** Sólo para tests: tamaño del almacén. */
  get size(): number {
    return this.carts.size;
  }
}

interface IdempotencyRecord {
  hash: string;
  state: 'in_progress' | 'completed';
  response: StoredResponse | null;
  expiresAt: number;
}

export class MemoryIdempotencyStore implements IdempotencyStore {
  private readonly records = new Map<string, IdempotencyRecord>();
  private readonly mutex = new Mutex();

  constructor(private readonly clock: Clock) {}

  private clean(): void {
    const now = this.clock.now();
    for (const [key, rec] of this.records) {
      if (rec.expiresAt <= now) this.records.delete(key);
    }
  }

  async acquire(key: string, requestHash: string, ttlMs: number): Promise<AcquireResult> {
    return this.mutex.run(() => {
      this.clean();
      const existing = this.records.get(key);
      if (existing) {
        if (existing.hash !== requestHash) {
          throw new IdempotencyConflictError(
            'La clave de idempotencia se usó con otro payload',
            'HASH_MISMATCH',
          );
        }
        if (existing.state === 'completed' && existing.response) {
          return { kind: 'replay', response: existing.response };
        }
        throw new IdempotencyConflictError('Petición idéntica aún en curso', 'IN_PROGRESS');
      }
      this.records.set(key, {
        hash: requestHash,
        state: 'in_progress',
        response: null,
        expiresAt: this.clock.now() + ttlMs,
      });
      return { kind: 'acquired' };
    });
  }

  async complete(key: string, response: StoredResponse, ttlMs: number): Promise<void> {
    return this.mutex.run(() => {
      const rec = this.records.get(key);
      if (!rec) return;
      rec.state = 'completed';
      rec.response = response;
      rec.expiresAt = this.clock.now() + ttlMs;
    });
  }

  async release(key: string): Promise<void> {
    return this.mutex.run(() => {
      const rec = this.records.get(key);
      if (rec?.state === 'in_progress') this.records.delete(key);
    });
  }
}

/** Bus de eventos en proceso. Publicación best-effort y consumidores idempotentes. */
export class InMemoryEventBus implements EventBus {
  private readonly handlers = new Set<EventHandler>();
  private readonly pending: Promise<void>[] = [];

  constructor(private readonly onError: (error: unknown) => void = () => {}) {}

  subscribe(handler: EventHandler): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  async publish(event: Parameters<EventBus['publish']>[0]): Promise<void> {
    for (const handler of this.handlers) {
      const p = Promise.resolve()
        .then(() => handler(event))
        .then(() => undefined)
        .catch((error) => this.onError(error));
      this.pending.push(p);
    }
  }

  async drain(): Promise<void> {
    const pending = this.pending.splice(0);
    await Promise.all(pending);
  }
}
