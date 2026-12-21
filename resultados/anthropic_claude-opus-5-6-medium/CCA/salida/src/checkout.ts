import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { Cart, CartStore, Line, Owner } from './cart-store.ts';
import { ApiError } from './errors.ts';

export type OrderItem = Line & { name: string; unitPriceCents: number };
export type Order = {
  id: string;
  status: string;
  totalCents: number;
  createdAt: Date;
  items: OrderItem[];
};

type Request = { user: Owner; idempotencyKey: string; expectedTotalCents: number };
type LockedProduct = { sku: string; name: string; priceCents: number; stock: number };

const SETTLE_RETRY_MS = 24 * 60 * 60 * 1000;

export class Checkout {
  readonly #pool: Pool;
  readonly #carts: CartStore;
  readonly #onSettleError: (error: unknown, orderId: string) => void;

  constructor(pool: Pool, carts: CartStore, onSettleError: (error: unknown, orderId: string) => void) {
    this.#pool = pool;
    this.#carts = carts;
    this.#onSettleError = onSettleError;
  }

  async run(request: Request): Promise<{ order: Order; created: boolean }> {
    const { user, idempotencyKey } = request;
    let order = await this.#find(user.id, idempotencyKey, null);
    let created = false;
    if (!order) {
      const cart = await this.#carts.get(user);
      if (cart.lines.length === 0) {
        // Otra petición con la misma clave pudo terminar entre las dos lecturas.
        order = await this.#find(user.id, idempotencyKey, null);
        if (!order) throw new ApiError(409, 'cart_empty', 'El carrito está vacío');
      } else {
        created = await this.#place(request, cart);
        order = await this.#find(user.id, idempotencyKey, cart.revision);
        if (!order) throw new Error('El pedido no aparece después de crearlo');
      }
    }

    // Fuera del plazo de la marca de Redis, repetir la resta ya no sería seguro.
    if (Date.now() - order.createdAt.getTime() < SETTLE_RETRY_MS) {
      try {
        await this.#carts.settle(user, order.id, order.items);
      } catch (error) {
        // El pedido ya está confirmado: no se puede responder con un error.
        this.#onSettleError(error, order.id);
      }
    }
    return { order, created };
  }

  /** Crea el pedido y descuenta stock en una transacción. false = ya existía. */
  async #place(request: Request, cart: Cart): Promise<boolean> {
    const client = await this.#pool.connect();
    let broken: Error | undefined;
    try {
      await client.query('begin');
      const created = await placeOrder(client, request, cart);
      await client.query('commit');
      return created;
    } catch (error) {
      await client.query('rollback').catch((e: Error) => { broken = e; });
      throw error;
    } finally {
      client.release(broken);
    }
  }

  async #find(userId: string, key: string, revision: string | null): Promise<Order | undefined> {
    const { rows } = await this.#pool.query<Order>(
      `select o.id, o.status, o.total_cents::float8 as "totalCents", o.created_at as "createdAt",
              (select json_agg(json_build_object(
                 'sku', i.sku, 'name', i.name, 'quantity', i.quantity,
                 'unitPriceCents', i.unit_price_cents) order by i.sku)
               from order_items i where i.order_id = o.id) as items
       from orders o
       where o.user_id = $1 and (o.idempotency_key = $2 or o.cart_revision = $3::uuid)
       order by (o.idempotency_key = $2) desc
       limit 1`,
      [userId, key, revision],
    );
    return rows[0];
  }
}

async function placeOrder(client: PoolClient, request: Request, cart: Cart): Promise<boolean> {
  const id = randomUUID();
  // Va primero: un duplicado simultáneo espera aquí a que el otro termine,
  // antes de tocar el stock.
  const inserted = await client.query(
    `insert into orders (id, user_id, idempotency_key, cart_revision, total_cents)
     values ($1, $2, $3, $4, $5) on conflict do nothing`,
    [id, request.user.id, request.idempotencyKey, cart.revision, request.expectedTotalCents],
  );
  if (inserted.rowCount === 0) return false;

  const skus = cart.lines.map((line) => line.sku);
  // Bloquear siempre en el mismo orden evita interbloqueos entre pedidos.
  const { rows } = await client.query<LockedProduct>(
    `select sku, name, price_cents as "priceCents", stock from products
     where active and sku = any($1) order by sku for update`,
    [skus],
  );
  const products = new Map(rows.map((row) => [row.sku, row]));

  const unavailable = cart.lines
    .filter((line) => (products.get(line.sku)?.stock ?? 0) < line.quantity)
    .map((line) => ({ ...line, stock: products.get(line.sku)?.stock ?? 0 }));
  if (unavailable.length > 0) {
    throw new ApiError(409, 'out_of_stock', 'No hay unidades suficientes de algún producto', unavailable);
  }

  const total = cart.lines.reduce((sum, l) => sum + l.quantity * products.get(l.sku)!.priceCents, 0);
  if (total !== request.expectedTotalCents) {
    throw new ApiError(409, 'total_changed', 'El total ha cambiado; revisa el carrito', { totalCents: total });
  }

  const quantities = cart.lines.map((line) => line.quantity);
  await client.query(
    `insert into order_items (order_id, sku, name, quantity, unit_price_cents)
     select $1, p.sku, p.name, l.quantity, p.price_cents
     from unnest($2::text[], $3::int[]) as l (sku, quantity) join products p using (sku)`,
    [id, skus, quantities],
  );
  await client.query(
    `update products p set stock = p.stock - l.quantity
     from unnest($1::text[], $2::int[]) as l (sku, quantity) where p.sku = l.sku`,
    [skus, quantities],
  );
  return true;
}
