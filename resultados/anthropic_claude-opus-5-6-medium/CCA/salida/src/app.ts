import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { Auth } from './auth.ts';
import { CartStore, type Cart } from './cart-store.ts';
import { CachedCatalog, PgCatalog } from './catalog.ts';
import { Checkout } from './checkout.ts';
import { limits as defaultLimits, type Limits } from './config.ts';
import { ApiError } from './errors.ts';
import type { RedisClient } from './redis.ts';

type Deps = {
  redis: RedisClient;
  pool: Pool;
  jwtSecret: Uint8Array;
  limits?: Limits;
  catalogTtlMs?: number;
  logger?: boolean;
};

const sku = { type: 'string', pattern: '^[A-Za-z0-9._-]{1,64}$' } as const;
const skuParams = { type: 'object', required: ['sku'], properties: { sku } } as const;

export function buildApp(deps: Deps): FastifyInstance {
  const { redis, pool } = deps;
  const limits = deps.limits ?? defaultLimits;
  const app = Fastify({
    logger: deps.logger ?? false,
    bodyLimit: 16 * 1024,
    // Estricto: ni "2" vale como cantidad ni se ignoran campos de más (p. ej. un precio).
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
  });
  const auth = new Auth(deps.jwtSecret);
  const carts = new CartStore(redis, limits);
  const catalog = new CachedCatalog(new PgCatalog(pool), deps.catalogTtlMs);
  const checkout = new Checkout(pool, carts, (error, orderId) =>
    app.log.error({ err: error, orderId }, 'Pedido creado, pero no se pudo vaciar el carrito'),
  );
  const quantity = { type: 'integer', minimum: 1, maximum: limits.maxQuantity } as const;

  app.setErrorHandler((error: Error & { statusCode?: number }, request, reply) => {
    if (error instanceof ApiError) {
      return reply.code(error.status).send({ error: error.code, message: error.message, details: error.details });
    }
    if (error.statusCode !== undefined && error.statusCode < 500) {
      return reply.code(error.statusCode).send({ error: 'bad_request', message: error.message });
    }
    request.log.error(error);
    return reply.code(503).send({ error: 'unavailable', message: 'Servicio no disponible, inténtalo de nuevo' });
  });
  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send({ error: 'not_found', message: 'Ruta no encontrada' }),
  );

  /** Los precios se resuelven al leer; el carrito nunca los guarda. */
  async function present(cart: Cart) {
    const products = cart.lines.length > 0 ? await catalog.getMany(cart.lines.map((l) => l.sku)) : new Map();
    const items = cart.lines.map((line) => {
      const product = products.get(line.sku);
      return {
        ...line,
        name: product?.name ?? null,
        unitPriceCents: product?.priceCents ?? null,
        subtotalCents: product ? product.priceCents * line.quantity : 0,
        available: product !== undefined && product.stock >= line.quantity,
      };
    });
    return {
      revision: cart.revision,
      currency: 'EUR',
      items,
      itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
      totalCents: items.reduce((sum, item) => sum + item.subtotalCents, 0),
    };
  }

  async function assertSellable(code: string) {
    if (!(await catalog.getMany([code])).has(code)) {
      throw new ApiError(404, 'product_not_found', 'El producto no existe o no está a la venta');
    }
  }

  app.get('/healthz', async () => ({ status: 'ok' }));
  app.get('/readyz', async () => {
    await Promise.all([redis.ping(), pool.query('select 1')]);
    return { status: 'ok' };
  });

  // No escribe nada: el carrito ocupa memoria solo cuando tiene productos.
  app.post('/v1/carts', async (_request, reply) => reply.code(201).send({ cartId: randomUUID() }));

  app.get('/v1/cart', async (request) => present(await carts.get(await auth.owner(request))));

  app.delete('/v1/cart', async (request, reply) => {
    await carts.clear(await auth.owner(request));
    return reply.code(204).send();
  });

  app.post<{ Body: { sku: string; quantity: number } }>(
    '/v1/cart/items',
    {
      schema: {
        body: {
          type: 'object', required: ['sku', 'quantity'], additionalProperties: false,
          properties: { sku, quantity },
        },
      },
    },
    async (request) => {
      const owner = await auth.owner(request);
      await assertSellable(request.body.sku);
      return present(await carts.add(owner, request.body.sku, request.body.quantity));
    },
  );

  app.put<{ Params: { sku: string }; Body: { quantity: number } }>(
    '/v1/cart/items/:sku',
    {
      schema: {
        params: skuParams,
        body: { type: 'object', required: ['quantity'], additionalProperties: false, properties: { quantity } },
      },
    },
    async (request) => {
      const owner = await auth.owner(request);
      await assertSellable(request.params.sku);
      return present(await carts.set(owner, request.params.sku, request.body.quantity));
    },
  );

  app.delete<{ Params: { sku: string } }>(
    '/v1/cart/items/:sku',
    { schema: { params: skuParams } },
    async (request) => present(await carts.remove(await auth.owner(request), request.params.sku)),
  );

  app.post('/v1/cart/merge', async (request) => {
    const user = await auth.user(request);
    const { cart, dropped } = await carts.merge(auth.guestId(request), user);
    return { ...(await present(cart)), dropped };
  });

  app.post<{ Body: { expectedTotalCents: number }; Headers: { 'idempotency-key': string } }>(
    '/v1/cart/checkout',
    {
      schema: {
        headers: {
          type: 'object', required: ['idempotency-key'],
          properties: { 'idempotency-key': { type: 'string', minLength: 8, maxLength: 128 } },
        },
        body: {
          type: 'object', required: ['expectedTotalCents'], additionalProperties: false,
          properties: { expectedTotalCents: { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER } },
        },
      },
    },
    async (request, reply) => {
      const { order, created } = await checkout.run({
        user: await auth.user(request),
        idempotencyKey: request.headers['idempotency-key'],
        expectedTotalCents: request.body.expectedTotalCents,
      });
      return reply.code(created ? 201 : 200).send(order);
    },
  );

  return app;
}
