import type { Pool } from 'pg';

export type Product = { sku: string; name: string; priceCents: number; stock: number };

export interface Catalog {
  /** Devuelve solo los productos que existen y están a la venta. */
  getMany(skus: string[]): Promise<Map<string, Product>>;
}

export class PgCatalog implements Catalog {
  readonly #pool: Pool;

  constructor(pool: Pool) {
    this.#pool = pool;
  }

  async getMany(skus: string[]): Promise<Map<string, Product>> {
    const { rows } = await this.#pool.query<Product>({
      name: 'catalog-get-many',
      text: `select sku, name, price_cents as "priceCents", stock
             from products where active and sku = any($1)`,
      values: [skus],
    });
    return new Map(rows.map((row) => [row.sku, row]));
  }
}

type Entry = { expires: number; product: Promise<Product | undefined> };

/**
 * Caché en memoria de cada instancia. Guarda promesas, no valores: si llegan mil
 * peticiones del mismo producto a la vez, solo una consulta llega a Postgres.
 * Los datos pueden tener hasta `ttlMs` de antigüedad; el checkout no la usa.
 */
export class CachedCatalog implements Catalog {
  readonly #source: Catalog;
  readonly #ttlMs: number;
  readonly #maxEntries: number;
  readonly #entries = new Map<string, Entry>();

  constructor(source: Catalog, ttlMs = 5_000, maxEntries = 50_000) {
    this.#source = source;
    this.#ttlMs = ttlMs;
    this.#maxEntries = maxEntries;
  }

  async getMany(skus: string[]): Promise<Map<string, Product>> {
    const now = Date.now();
    const missing = skus.filter((sku) => !((this.#entries.get(sku)?.expires ?? 0) > now));
    if (missing.length > 0) this.#load(missing, now);

    // Se recogen antes de expulsar entradas: alguna puede ser de esta misma petición.
    const wanted = skus.map((sku) => this.#entries.get(sku)!.product);
    this.#evict();
    const found = await Promise.all(wanted);
    return new Map(found.filter((p) => p !== undefined).map((p) => [p.sku, p]));
  }

  #load(skus: string[], now: number): void {
    const batch = this.#source.getMany(skus);
    for (const sku of skus) {
      const entry: Entry = { expires: now + this.#ttlMs, product: batch.then((found) => found.get(sku)) };
      // Un fallo no se queda en caché.
      entry.product.catch(() => {
        if (this.#entries.get(sku) === entry) this.#entries.delete(sku);
      });
      this.#entries.delete(sku);
      this.#entries.set(sku, entry);
    }
  }

  /** Map conserva el orden de inserción: se descarta primero lo más antiguo. */
  #evict(): void {
    for (const sku of this.#entries.keys()) {
      if (this.#entries.size <= this.#maxEntries) return;
      this.#entries.delete(sku);
    }
  }
}
