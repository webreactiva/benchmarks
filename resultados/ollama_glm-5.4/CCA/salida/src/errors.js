/**
 * Errores tipados del dominio del carrito.
 * Todos heredan de CartError para poder capturarlos de forma genérica.
 */
export class CartError extends Error {
  constructor(message, { cause } = {}) {
    super(message);
    this.name = 'CartError';
    if (cause !== undefined) this.cause = cause;
  }
}

/** Datos de entrada inválidos (producto, cantidad, opciones...). */
export class ValidationError extends CartError {
  constructor(message, options) {
    super(message, options);
    this.name = 'ValidationError';
  }
}

/** La línea solicitada no existe en el carrito. */
export class LineNotFoundError extends CartError {
  constructor(message, options) {
    super(message, options);
    this.name = 'LineNotFoundError';
  }
}

/** No hay stock suficiente para la operación solicitada. */
export class OutOfStockError extends CartError {
  constructor(message, options) {
    super(message, options);
    this.name = 'OutOfStockError';
  }
}

/** Cupón inexistente o catálogo de cupones no configurado. */
export class CouponError extends CartError {
  constructor(message, options) {
    super(message, options);
    this.name = 'CouponError';
  }
}

/** Estado persistido incompatible o corrupto. */
export class StateError extends CartError {
  constructor(message, options) {
    super(message, options);
    this.name = 'StateError';
  }
}
