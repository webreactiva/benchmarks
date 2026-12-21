import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import type { ProductCatalog } from './catalog.js';
import { addItem, removeItem, setQuantity, type Cart, type CartLine } from './domain.js';
import { AppError, cartNotFound } from './errors.js';
import type { CartRepository } from './repository/types.js';

const MAX_ATTEMPTS = 25;
const REMEMBERED_KEYS = 50;

export interface WriteOptions {
  /** Versión que el cliente cree estar modificando (cabecera If-Match). */
  expectedVersion?: number;
  idempotencyKey?: string;
}

export class CartService {
  constructor(
    private readonly carts: CartRepository,
    private readonly catalog: ProductCatalog,
  ) {}

  async create() {
    const now = new Date().toISOString();
    const cart: Cart = { id: randomUUID(), version: 1, lines: [], applied: [], createdAt: now, updatedAt: now };
    await this.carts.create(cart);
    return this.view(cart);
  }

  async get(id: string) {
    const cart = await this.carts.get(id);
    if (!cart) throw cartNotFound();
    return this.view(cart);
  }

  async add(id: string, productId: string, quantity: number, options: WriteOptions = {}) {
    return this.mutate(id, ['add', productId, quantity], options, async (lines) => {
      if (!(await this.catalog.getMany([productId])).has(productId)) {
        throw new AppError(422, 'UNKNOWN_PRODUCT', 'El producto no existe en el catálogo');
      }
      return addItem(lines, productId, quantity);
    });
  }

  async update(id: string, productId: string, quantity: number, options: WriteOptions = {}) {
    return this.mutate(id, ['set', productId, quantity], options, (lines) => setQuantity(lines, productId, quantity));
  }

  async remove(id: string, productId: string, options: WriteOptions = {}) {
    return this.mutate(id, ['remove', productId], options, (lines) => removeItem(lines, productId));
  }

  async delete(id: string) {
    if (!(await this.carts.delete(id))) throw cartNotFound();
  }

  /** Concurrencia optimista: leer, calcular y guardar solo si nadie ha escrito entretanto. */
  private async mutate(
    id: string,
    operation: (string | number)[],
    { expectedVersion, idempotencyKey }: WriteOptions,
    change: (lines: CartLine[]) => CartLine[] | Promise<CartLine[]>,
  ) {
    const fingerprint = createHash('sha256').update(JSON.stringify(operation)).digest('base64url');

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const cart = await this.carts.get(id);
      if (!cart) throw cartNotFound();

      // Va antes de If-Match: un reintento legítimo llega con la versión ya superada.
      const previous = cart.applied.find((a) => a.key === idempotencyKey);
      if (previous) {
        if (previous.fingerprint !== fingerprint) {
          throw new AppError(422, 'IDEMPOTENCY_KEY_REUSED', 'Idempotency-Key ya usada con otra operación');
        }
        return this.view(cart);
      }
      if (expectedVersion !== undefined && cart.version !== expectedVersion) {
        throw new AppError(412, 'VERSION_MISMATCH', 'El carrito ha cambiado, vuelva a leerlo');
      }

      const next: Cart = {
        ...cart,
        version: cart.version + 1,
        lines: await change(cart.lines),
        applied: idempotencyKey
          ? [...cart.applied, { key: idempotencyKey, fingerprint }].slice(-REMEMBERED_KEYS)
          : cart.applied,
        updatedAt: new Date().toISOString(),
      };

      const result = await this.carts.save(next, cart.version);
      if (result === 'saved') return this.view(next);
      if (result === 'not_found') throw cartNotFound();
      // Espera aleatoria creciente para que los competidores no choquen otra vez.
      await sleep(Math.random() * Math.min(2 ** attempt, 50));
    }
    throw new AppError(409, 'TOO_MUCH_CONTENTION', 'Demasiadas escrituras simultáneas en este carrito, reintente');
  }

  /** Los precios se calculan al leer, con el catálogo vigente. */
  private async view(cart: Cart) {
    const products = await this.catalog.getMany(cart.lines.map((l) => l.productId));
    const items = cart.lines.map(({ productId, quantity }) => {
      const product = products.get(productId);
      return product
        ? {
            productId,
            quantity,
            available: true,
            name: product.name,
            unitPriceCents: product.unitPriceCents,
            lineTotalCents: product.unitPriceCents * quantity,
          }
        : { productId, quantity, available: false, lineTotalCents: 0 };
    });
    return {
      id: cart.id,
      version: cart.version,
      currency: 'EUR',
      items,
      itemCount: items.reduce((sum, i) => sum + i.quantity, 0),
      subtotalCents: items.reduce((sum, i) => sum + i.lineTotalCents, 0),
      createdAt: cart.createdAt,
      updatedAt: cart.updatedAt,
    };
  }
}
