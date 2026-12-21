import type { FastifyRequest } from 'fastify';
import { jwtVerify } from 'jose';
import type { Owner } from './cart-store.ts';
import { ApiError } from './errors.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export class Auth {
  readonly #secret: Uint8Array;

  constructor(secret: Uint8Array) {
    this.#secret = secret;
  }

  /** Usuario si hay token; si no, el invitado de X-Cart-Id. */
  async owner(request: FastifyRequest): Promise<Owner> {
    if (request.headers.authorization !== undefined) return this.user(request);
    return { type: 'guest', id: this.guestId(request) };
  }

  async user(request: FastifyRequest): Promise<Owner> {
    const token = /^Bearer (\S+)$/i.exec(request.headers.authorization ?? '')?.[1];
    if (!token) throw new ApiError(401, 'unauthorized', 'Hace falta iniciar sesión');
    try {
      const { payload } = await jwtVerify(token, this.#secret, {
        algorithms: ['HS256'],
        requiredClaims: ['sub', 'exp'],
      });
      if (payload.sub) return { type: 'user', id: payload.sub };
    } catch {
      // Se responde igual para cualquier token no válido.
    }
    throw new ApiError(401, 'unauthorized', 'Token no válido o caducado');
  }

  guestId(request: FastifyRequest): string {
    const id = request.headers['x-cart-id'];
    if (typeof id !== 'string' || !UUID.test(id)) {
      throw new ApiError(401, 'cart_id_required', 'Falta un X-Cart-Id válido; créalo con POST /v1/carts');
    }
    return id;
  }
}
