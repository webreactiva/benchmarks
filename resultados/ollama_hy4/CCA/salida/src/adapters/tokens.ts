import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Clock, TokenService } from '../ports.js';
import { randomSecret } from './util.js';

interface TokenPayload {
  sub: string;
  iat: number;
  exp: number;
}

/**
 * Autenticación SIN ESTADO: el token es un HMAC firmado con un secreto
 * compartido. No hay sesión en memoria ni en Redis, por lo que cualquier réplica
 * puede validar cualquier petición (clave para escalar horizontalmente).
 * En producción el secreto debe venir de un gestor de secretos con rotación.
 */
export class HmacTokenService implements TokenService {
  private readonly ttlMs: number;

  constructor(
    private readonly secret: string,
    private readonly clock: Clock,
    ttlMs = 24 * 60 * 60 * 1000,
  ) {
    this.ttlMs = ttlMs;
  }

  issue(userId: string): string {
    const now = this.clock.now();
    const payload: TokenPayload = { sub: userId, iat: now, exp: now + this.ttlMs };
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = this.sign(body);
    return `v1.${body}.${sig}`;
  }

  verify(token: string): string | null {
    const parts = token.split('.');
    if (parts.length !== 3 || parts[0] !== 'v1') return null;
    const [, body, sig] = parts as [string, string, string];
    const expected = this.sign(body);
    if (!constantTimeEquals(sig, expected)) return null;
    try {
      const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
      if (typeof payload.sub !== 'string' || typeof payload.exp !== 'number') return null;
      if (payload.exp <= this.clock.now()) return null;
      return payload.sub;
    } catch {
      return null;
    }
  }

  newGuestSecret(): string {
    return randomSecret(32);
  }

  hashGuestSecret(secret: string): string {
    return createHmac('sha256', this.secret).update(`guest:${secret}`).digest('hex');
  }

  guestSecretMatches(secret: string, hash: string): boolean {
    return constantTimeEquals(this.hashGuestSecret(secret), hash);
  }

  private sign(body: string): string {
    return createHmac('sha256', this.secret).update(`token:${body}`).digest('base64url');
  }
}

function constantTimeEquals(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}
