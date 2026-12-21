import Fastify, { type FastifyReply, type FastifyRequest, type FastifyServerOptions } from 'fastify';
import { MAX_QUANTITY } from './domain.js';
import { AppError } from './errors.js';
import type { CartRepository } from './repository/types.js';
import type { CartService, WriteOptions } from './service.js';

const cartId = { type: 'string', format: 'uuid' };
const productId = { type: 'string', minLength: 1, maxLength: 64 };
const quantity = { type: 'integer', minimum: 1, maximum: MAX_QUANTITY };
const params = (properties: object) => ({ type: 'object', properties });
const body = (properties: Record<string, object>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

type CartParams = { id: string };
type ItemParams = { id: string; productId: string };

export function buildApp(service: CartService, repository: CartRepository, options: FastifyServerOptions = {}) {
  const app = Fastify({
    bodyLimit: 4 * 1024,
    // Sin conversiones implícitas: "2" no es una cantidad válida.
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
    ...options,
  });

  app.setErrorHandler((error: Error & { statusCode?: number; code?: string }, request, reply) => {
    const status = error instanceof AppError ? error.status : (error.statusCode ?? 500);
    if (status >= 500) request.log.error(error);
    if (status === 503) reply.header('retry-after', '1');
    const known = error instanceof AppError || status < 500;
    reply.status(status).send({
      error: {
        code: known ? (error.code ?? 'BAD_REQUEST') : 'INTERNAL_ERROR',
        message: known ? error.message : 'Error interno',
      },
    });
  });

  const send = (reply: FastifyReply, cart: { version: number }) =>
    reply.header('etag', `"${cart.version}"`).send(cart);

  app.get('/health/live', async () => ({ status: 'ok' }));
  app.get('/health/ready', async () => {
    await repository.ping();
    return { status: 'ok' };
  });

  app.post('/v1/carts', async (_request, reply) => {
    const cart = await service.create();
    reply.status(201).header('location', `/v1/carts/${cart.id}`);
    return send(reply, cart);
  });

  app.get<{ Params: CartParams }>('/v1/carts/:id', { schema: { params: params({ id: cartId }) } }, async (request, reply) =>
    send(reply, await service.get(request.params.id)),
  );

  app.delete<{ Params: CartParams }>('/v1/carts/:id', { schema: { params: params({ id: cartId }) } }, async (request, reply) => {
    await service.delete(request.params.id);
    return reply.status(204).send();
  });

  app.post<{ Params: CartParams; Body: { productId: string; quantity: number } }>(
    '/v1/carts/:id/items',
    { schema: { params: params({ id: cartId }), body: body({ productId, quantity }) } },
    async (request, reply) => {
      const { productId, quantity } = request.body;
      return send(reply, await service.add(request.params.id, productId, quantity, writeOptions(request)));
    },
  );

  app.put<{ Params: ItemParams; Body: { quantity: number } }>(
    '/v1/carts/:id/items/:productId',
    { schema: { params: params({ id: cartId, productId }), body: body({ quantity }) } },
    async (request, reply) => {
      const { id, productId } = request.params;
      return send(reply, await service.update(id, productId, request.body.quantity, writeOptions(request)));
    },
  );

  app.delete<{ Params: ItemParams }>(
    '/v1/carts/:id/items/:productId',
    { schema: { params: params({ id: cartId, productId }) } },
    async (request, reply) => {
      const { id, productId } = request.params;
      return send(reply, await service.remove(id, productId, writeOptions(request)));
    },
  );

  return app;
}

function writeOptions(request: FastifyRequest): WriteOptions {
  const ifMatch = request.headers['if-match'];
  const key = request.headers['idempotency-key'];
  const options: WriteOptions = {};
  if (ifMatch !== undefined) {
    const version = /^"(\d{1,15})"$/.exec(ifMatch)?.[1];
    if (!version) throw new AppError(400, 'INVALID_IF_MATCH', 'If-Match debe tener el formato "3"');
    options.expectedVersion = Number(version);
  }
  if (key !== undefined) {
    if (typeof key !== 'string' || key.length < 1 || key.length > 128) {
      throw new AppError(400, 'INVALID_IDEMPOTENCY_KEY', 'Idempotency-Key debe tener entre 1 y 128 caracteres');
    }
    options.idempotencyKey = key;
  }
  return options;
}
