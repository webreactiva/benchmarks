import type { Catalog } from '../ports.js';
import type { Coupon, Product, Sku } from '../domain/types.js';
import type { Clock } from '../ports.js';

export class StaticCatalog implements Catalog {
  private readonly products = new Map<Sku, Product>();
  private readonly coupons = new Map<string, Coupon>();

  constructor(products: readonly Product[] = [], coupons: readonly Coupon[] = []) {
    for (const p of products) this.products.set(p.sku, p);
    for (const c of coupons) this.coupons.set(c.code.toUpperCase(), c);
  }

  async getProducts(skus: readonly Sku[]): Promise<Readonly<Record<Sku, Product | null>>> {
    const out: Record<Sku, Product | null> = {};
    for (const sku of new Set(skus)) out[sku] = this.products.get(sku) ?? null;
    return out;
  }

  async getCoupon(code: string): Promise<Coupon | null> {
    return this.coupons.get(code.toUpperCase()) ?? null;
  }

  async list(): Promise<readonly Product[]> {
    return [...this.products.values()];
  }

  /** Para tests y administración: cambia precio/disponibilidad en caliente. */
  upsert(product: Product): void {
    this.products.set(product.sku, product);
  }

  remove(sku: Sku): void {
    this.products.delete(sku);
  }
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Decorador cache-aside para el catálogo (que en producción sería un servicio
 * remoto / Postgres). Incluye:
 *  - caché con TTL y caché negativa (SKUs inexistentes),
 *  - single-flight: las peticiones simultáneas del mismo SKU comparten UNA sola
 *    llamada al origen (evita stampede al escalar),
 *  - invalidación explícita por SKU.
 */
export class CachedCatalog implements Catalog {
  private readonly products = new Map<Sku, CacheEntry<Product | null>>();
  private readonly coupons = new Map<string, CacheEntry<Coupon | null>>();
  private readonly inFlight = new Map<string, Promise<unknown>>();

  constructor(
    private readonly source: Catalog,
    private readonly clock: Clock,
    private readonly ttlMs = 30_000,
  ) {}

  async getProducts(skus: readonly Sku[]): Promise<Readonly<Record<Sku, Product | null>>> {
    const now = this.clock.now();
    const unique = [...new Set(skus)];
    const missing: Sku[] = [];
    const result: Record<Sku, Product | null> = {};

    for (const sku of unique) {
      const hit = this.products.get(sku);
      if (hit && hit.expiresAt > now) result[sku] = hit.value;
      else missing.push(sku);
    }
    if (missing.length === 0) return result;

    // Un único vuelo por lote de SKUs pendientes.
    const key = `products:${[...missing].sort().join(',')}`;
    const pending = this.inFlight.get(key) as Promise<Readonly<Record<Sku, Product | null>>> | undefined;
    const fetched = pending ?? this.source.getProducts(missing);
    if (!pending) {
      this.inFlight.set(
        key,
        fetched.finally(() => this.inFlight.delete(key)),
      );
    }
    const fromSource = await fetched;

    for (const sku of missing) {
      const value = fromSource[sku] ?? null;
      result[sku] = value;
      this.products.set(sku, { value, expiresAt: now + this.ttlMs });
    }
    return result;
  }

  async getCoupon(code: string): Promise<Coupon | null> {
    const key = code.toUpperCase();
    const hit = this.coupons.get(key);
    const now = this.clock.now();
    if (hit && hit.expiresAt > now) return hit.value;
    const value = await this.source.getCoupon(key);
    this.coupons.set(key, { value, expiresAt: now + this.ttlMs });
    return value;
  }

  async list(): Promise<readonly Product[]> {
    return this.source.list();
  }

  invalidateProducts(skus: readonly Sku[]): void {
    for (const sku of skus) this.products.delete(sku);
  }

  invalidateCoupons(): void {
    this.coupons.clear();
  }
}

/** Catálogo de ejemplo para arrancar sin servicios externos. */
export function demoCatalog(): StaticCatalog {
  const products: Product[] = [
    {
      sku: 'SKU-TSHIRT-BLK',
      name: 'Camiseta negra',
      unitPriceMinor: 1_990,
      currency: 'EUR',
      available: true,
      maxQuantityPerCart: 10,
      taxRateBps: 2_100,
    },
    {
      sku: 'SKU-MUG',
      name: 'Taza de cerámica',
      unitPriceMinor: 1_250,
      currency: 'EUR',
      available: true,
      maxQuantityPerCart: 20,
      taxRateBps: 2_100,
    },
    {
      sku: 'SKU-BOOK',
      name: 'Libro de arquitectura',
      unitPriceMinor: 3_500,
      currency: 'EUR',
      available: true,
      maxQuantityPerCart: 5,
      taxRateBps: 400, // IVA reducido
    },
    {
      sku: 'SKU-SOLDOUT',
      name: 'Edición limitada (agotada)',
      unitPriceMinor: 9_900,
      currency: 'EUR',
      available: false,
      maxQuantityPerCart: 2,
      taxRateBps: 2_100,
    },
    {
      sku: 'SKU-USD',
      name: 'Producto en USD',
      unitPriceMinor: 1_000,
      currency: 'USD',
      available: true,
      maxQuantityPerCart: 5,
      taxRateBps: 0,
    },
  ];
  const coupons: Coupon[] = [
    {
      code: 'WELCOME10',
      kind: 'percentage',
      value: 1_000, // 10 %
      minSubtotalMinor: 0,
      currency: 'EUR',
      active: true,
    },
    {
      code: 'SAVE500',
      kind: 'fixed',
      value: 500,
      minSubtotalMinor: 2_000,
      currency: 'EUR',
      active: true,
    },
    {
      code: 'EXPIRED',
      kind: 'percentage',
      value: 5_000,
      minSubtotalMinor: 0,
      currency: 'EUR',
      active: false,
    },
  ];
  return new StaticCatalog(products, coupons);
}
