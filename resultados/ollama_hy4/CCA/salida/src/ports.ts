import type { Cart, CartEvent, Coupon, Product, Sku } from './domain/types.js';

/**
 * PUERTOS (interfaces). El dominio y la aplicación no conocen Redis, HTTP ni
 * Postgres: sólo estos contratos. Cambiar de infraestructura (memoria -> Redis
 * Cluster -> otro motor) no requiere tocar una sola línea de lógica de negocio.
 */

export interface CartStore {
  get(cartId: string): Promise<Cart | null>;
  /** Crea sólo si no existe; devuelve el estado ganador. */
  getOrCreate(candidate: Cart): Promise<{ cart: Cart; created: boolean }>;
  /**
   * Escritura atómica con control de concurrencia optimista (compare-and-swap).
   * Lanza VersionConflictError si `expectedVersion` no coincide con el estado
   * almacenado. Es la primitiva que permite escalar sin bloqueos distribuidos.
   *
   * @throws VersionConflictError
   */
  compareAndSwap(cart: Cart, expectedVersion: number): Promise<void>;
  /**
   * Variante atómica de dos claves para la fusión de carritos: actualiza el
   * destino y borra el origen sólo si AMBAS versiones siguen siendo las leídas.
   */
  compareAndSwapPair(
    destination: Cart,
    destinationExpectedVersion: number,
    sourceId: string,
    sourceExpectedVersion: number,
  ): Promise<void>;
  delete(cartId: string): Promise<void>;
  /** Renueva el TTL (expiración deslizante) en las lecturas. */
  touch(cartId: string, expiresAt: number): Promise<void>;
  ping(): Promise<boolean>;
}

export interface Catalog {
  /** Resolución por LOTE: evita el patrón N+1 al precio de un carrito grande. */
  getProducts(skus: readonly Sku[]): Promise<Readonly<Record<Sku, Product | null>>>;
  getCoupon(code: string): Promise<Coupon | null>;
  list(): Promise<readonly Product[]>;
}

export interface StoredResponse {
  readonly status: number;
  readonly body: unknown;
}

export type AcquireResult =
  | { readonly kind: 'acquired' }
  | { readonly kind: 'replay'; readonly response: StoredResponse };

export interface IdempotencyStore {
  /**
   * Marca la clave como "en curso" de forma atómica, o devuelve la respuesta
   * cacheada si el comando ya se completó. Evita duplicar altas ante reintentos
   * de red, timeouts o reenvíos del cliente.
   */
  acquire(key: string, requestHash: string, ttlMs: number): Promise<AcquireResult>;
  complete(key: string, response: StoredResponse, ttlMs: number): Promise<void>;
  release(key: string): Promise<void>;
}

export interface EventPublisher {
  publish(event: CartEvent): Promise<void>;
}

export type EventHandler = (event: CartEvent) => void | Promise<void>;

export interface EventBus extends EventPublisher {
  subscribe(handler: EventHandler): () => void;
  /** Espera a que se entreguen los eventos (sólo para tests). */
  drain(): Promise<void>;
}

export interface Clock {
  now(): number;
}

export interface IdGenerator {
  cartId(): string;
  eventId(): string;
}

export interface TokenService {
  /** Token de usuario sin estado: cualquier réplica puede verificarlo. */
  issue(userId: string): string;
  verify(token: string): string | null;
  newGuestSecret(): string;
  hashGuestSecret(secret: string): string;
  /** Comparación en tiempo constante. */
  guestSecretMatches(secret: string, hash: string): boolean;
}

export interface RateLimiter {
  consume(key: string): Promise<{ allowed: boolean; retryAfterSeconds: number }>;
}

export interface Logger {
  info(message: string, fields?: Record<string, unknown>): void;
  warn(message: string, fields?: Record<string, unknown>): void;
  error(message: string, fields?: Record<string, unknown>): void;
}
