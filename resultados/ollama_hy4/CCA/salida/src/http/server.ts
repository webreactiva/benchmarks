import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { createHash } from 'node:crypto';
import { ZodError } from 'zod';
import type { CartStore, Catalog, Logger, RateLimiter, TokenService } from '../ports.js';
import type { Caller, CartService } from '../application/cart-service.js';
import type { Config } from '../config.js';
import { DomainError, RateLimitError, UnauthorizedError } from '../domain/errors.js';
import {
  addItemBody,
  cartParams,
  couponBody,
  createCartBody,
  devTokenBody,
  idempotencyKeySchema,
  itemParams,
  mergeBody,
  parse,
  setQuantityBody,
} from './schemas.js';

export interface HttpDeps {
  readonly config: Config;
  readonly service: CartService;
  readonly catalog: Catalog;
  readonly tokens: TokenService;
  readonly rateLimiter: RateLimiter;
  readonly store: CartStore;
  readonly logger: Logger;
}

function readIdempotencyKey(request: FastifyRequest): string | undefined {
  const raw = request.headers['idempotency-key'];
  if (raw === undefined) return undefined;
  return parse(idempotencyKeySchema, Array.isArray(raw) ? raw[0] : raw);
}

function callerFrom(request: FastifyRequest, tokens: TokenService): Caller {
  const authorization = request.headers.authorization;
  if (typeof authorization === 'string' && authorization.startsWith('Bearer ')) {
    const userId = tokens.verify(authorization.slice('Bearer '.length).trim());
    if (!userId) throw new UnauthorizedError('Token de usuario no válido o caducado');
    return { kind: 'user', userId };
  }
  const guest = request.headers['x-cart-token'];
  if (typeof guest === 'string' && guest.length > 0) {
    return { kind: 'guest', secret: guest };
  }
  throw new UnauthorizedError('Se requiere Authorization: Bearer <token> o X-Cart-Token');
}

export async function buildApp(deps: HttpDeps): Promise<FastifyInstance> {
  const app = Fastify({
    logger: false,
    bodyLimit: 64 * 1024,
    trustProxy: true,
    requestIdHeader: 'x-request-id',
  });

  // --- Errores: un único mapeo dominio -> HTTP, sin filtrar stack traces -----
  app.setErrorHandler((error: Error, request: FastifyRequest, reply: FastifyReply) => {
    if (error instanceof DomainError) {
      if (error.httpStatus === 429) {
        const seconds = Number(error.details['retryAfterSeconds'] ?? 1);
        reply.header('Retry-After', String(seconds));
      }
      reply.status(error.httpStatus).send(error.toJSON());
      return;
    }
    if (error instanceof ZodError) {
      reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Petición inválida', details: error.flatten() },
      });
      return;
    }
    deps.logger.error('Error no controlado', {
      requestId: request.id,
      method: request.method,
      url: request.url,
      error: error.message,
    });
    reply.status(500).send({ error: { code: 'INTERNAL_ERROR', message: 'Error interno' } });
  });

  app.addHook('onRequest', async (request) => {
    if (request.url.startsWith('/healthz') || request.url.startsWith('/readyz')) return;
    const identity =
      request.headers['x-cart-token'] ?? request.headers.authorization ?? 'anon';
    const key = createHash('sha256')
      .update(`${request.ip}:${String(identity)}`)
      .digest('hex');
    const result = await deps.rateLimiter.consume(key);
    if (!result.allowed) throw new RateLimitError(result.retryAfterSeconds);
  });

  app.addHook('onResponse', async (request, reply) => {
    deps.logger.info('http', {
      requestId: request.id,
      method: request.method,
      url: request.url,
      status: reply.statusCode,
      durationMs: Math.round(reply.elapsedTime),
    });
  });

  // --- Salud (sin dependencias / con dependencia) ----------------------------
  app.get('/healthz', async () => ({ status: 'ok' }));
  app.get('/readyz', async (_request, reply) => {
    const ok = await deps.store.ping();
    if (!ok) return reply.status(503).send({ status: 'unavailable', store: 'down' });
    return { status: 'ok', store: 'up' };
  });

  // --- Catálogo de demo ------------------------------------------------------
  app.get('/v1/products', async () => ({ products: await deps.catalog.list() }));

  // --- Utilidad de desarrollo para obtener un token de usuario ---------------
  app.post('/v1/auth/dev-token', async (request, reply) => {
    if (deps.config.nodeEnv === 'production') {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'No disponible' } });
    }
    const body = parse(devTokenBody, request.body);
    return { token: deps.tokens.issue(body.userId), tokenType: 'Bearer' };
  });

  // --- Carritos --------------------------------------------------------------
  app.post('/v1/carts', async (request, reply) => {
    const body = parse(createCartBody, request.body ?? {});
    const result = await deps.service.createGuestCart(body.currency);
    return reply.status(201).send({ ...result.view, cartToken: result.cartToken });
  });

  app.get('/v1/carts/me', async (request) => {
    return deps.service.getOrCreateUserCart(callerFrom(request, deps.tokens));
  });

  app.post('/v1/carts/me/merge', async (request) => {
    const body = parse(mergeBody, request.body);
    const result = await deps.service.merge(callerFrom(request, deps.tokens), body);
    // Misma forma que cualquier otro carrito, más los avisos propios de la fusión.
    return { ...result.view, warnings: [...result.view.warnings, ...result.warnings] };
  });

  app.get('/v1/carts/:cartId', async (request) => {
    const { cartId } = parse(cartParams, request.params);
    return deps.service.getCart(cartId, callerFrom(request, deps.tokens));
  });

  app.post('/v1/carts/:cartId/items', async (request, reply) => {
    const { cartId } = parse(cartParams, request.params);
    const body = parse(addItemBody, request.body);
    const view = await deps.service.addItem(cartId, callerFrom(request, deps.tokens), {
      ...body,
      idempotencyKey: readIdempotencyKey(request),
    });
    return reply.status(200).send(view);
  });

  app.put('/v1/carts/:cartId/items/:sku', async (request) => {
    const { cartId, sku } = parse(itemParams, request.params);
    const body = parse(setQuantityBody, request.body);
    return deps.service.setQuantity(cartId, callerFrom(request, deps.tokens), {
      sku,
      quantity: body.quantity,
      idempotencyKey: readIdempotencyKey(request),
    });
  });

  app.delete('/v1/carts/:cartId/items/:sku', async (request) => {
    const { cartId, sku } = parse(itemParams, request.params);
    return deps.service.removeItem(cartId, callerFrom(request, deps.tokens), {
      sku,
      idempotencyKey: readIdempotencyKey(request),
    });
  });

  app.delete('/v1/carts/:cartId/items', async (request) => {
    const { cartId } = parse(cartParams, request.params);
    return deps.service.clear(cartId, callerFrom(request, deps.tokens), {
      idempotencyKey: readIdempotencyKey(request),
    });
  });

  app.post('/v1/carts/:cartId/coupon', async (request) => {
    const { cartId } = parse(cartParams, request.params);
    const body = parse(couponBody, request.body);
    return deps.service.applyCoupon(cartId, callerFrom(request, deps.tokens), {
      ...body,
      idempotencyKey: readIdempotencyKey(request),
    });
  });

  app.delete('/v1/carts/:cartId/coupon', async (request) => {
    const { cartId } = parse(cartParams, request.params);
    return deps.service.removeCoupon(cartId, callerFrom(request, deps.tokens), {
      idempotencyKey: readIdempotencyKey(request),
    });
  });

  app.post('/v1/carts/:cartId/checkout', async (request) => {
    const { cartId } = parse(cartParams, request.params);
    return deps.service.checkout(cartId, callerFrom(request, deps.tokens));
  });

  return app;
}
