/** Errores de dominio con código estable y mapeo HTTP explícito. */
export class DomainError extends Error {
  readonly code: string;
  readonly httpStatus: number;
  readonly details: Readonly<Record<string, unknown>>;

  constructor(
    code: string,
    message: string,
    httpStatus = 400,
    details: Readonly<Record<string, unknown>> = {},
  ) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
    Error.captureStackTrace?.(this, new.target);
  }

  toJSON(): Record<string, unknown> {
    return { error: { code: this.code, message: this.message, details: this.details } };
  }
}

export class ValidationError extends DomainError {
  constructor(message: string, details: Record<string, unknown> = {}) {
    super('VALIDATION_ERROR', message, 400, details);
  }
}

export class UnauthorizedError extends DomainError {
  constructor(message = 'No autorizado') {
    super('UNAUTHORIZED', message, 401);
  }
}

export class ForbiddenError extends DomainError {
  constructor(message = 'Prohibido') {
    super('FORBIDDEN', message, 403);
  }
}

export class NotFoundError extends DomainError {
  constructor(message = 'Carrito no encontrado') {
    super('CART_NOT_FOUND', message, 404);
  }
}

/** Conflicto de versión: otra réplica ganó la carrera. El cliente puede reintentar. */
export class VersionConflictError extends DomainError {
  constructor(message = 'El carrito cambió concurrentemente; reintente') {
    super('VERSION_CONFLICT', message, 409);
  }
}

export class ProductNotFoundError extends DomainError {
  constructor(sku: string) {
    super('PRODUCT_NOT_FOUND', `Producto no encontrado: ${sku}`, 404, { sku });
  }
}

export class ProductUnavailableError extends DomainError {
  constructor(sku: string) {
    super('PRODUCT_UNAVAILABLE', `Producto no disponible: ${sku}`, 409, { sku });
  }
}

export class QuantityLimitError extends DomainError {
  constructor(sku: string, max: number) {
    super('QUANTITY_LIMIT', `Cantidad máxima superada para ${sku}`, 422, { sku, max });
  }
}

export class CartLimitError extends DomainError {
  constructor(max: number) {
    super('CART_LIMIT', `El carrito admite como máximo ${max} líneas distintas`, 422, { max });
  }
}

export class CurrencyMismatchError extends DomainError {
  constructor(expected: string, got: string) {
    super('CURRENCY_MISMATCH', `El producto usa ${got} pero el carrito usa ${expected}`, 422, {
      expected,
      got,
    });
  }
}

export class CouponError extends DomainError {
  constructor(code: string, reason: string) {
    super('COUPON_INVALID', `Cupón ${code} no aplicable: ${reason}`, 422, { code, reason });
  }
}

export class CartExpiredError extends DomainError {
  constructor() {
    super('CART_EXPIRED', 'El carrito ha caducado', 410);
  }
}

export class IdempotencyConflictError extends DomainError {
  readonly reason: 'IN_PROGRESS' | 'HASH_MISMATCH';

  constructor(
    message = 'Petición con la misma clave en curso o con payload distinto',
    reason: 'IN_PROGRESS' | 'HASH_MISMATCH' = 'IN_PROGRESS',
  ) {
    super('IDEMPOTENCY_CONFLICT', message, 409, { reason });
    this.reason = reason;
  }
}

export class RateLimitError extends DomainError {
  constructor(retryAfterSeconds: number) {
    super('RATE_LIMITED', 'Demasiadas peticiones', 429, { retryAfterSeconds });
  }
}
