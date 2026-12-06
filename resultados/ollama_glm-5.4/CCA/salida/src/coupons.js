import { ValidationError } from './errors.js';

/**
 * Normaliza un código de cupón: sin espacios y en mayúsculas.
 * @param {string} code
 * @returns {string}
 */
export function normalizeCouponCode(code) {
  if (typeof code !== 'string') {
    throw new ValidationError('El código de cupón debe ser una cadena de texto');
  }
  const normalized = code.trim().toUpperCase();
  if (normalized === '') {
    throw new ValidationError('El código de cupón no puede estar vacío');
  }
  return normalized;
}

/**
 * Catálogo de cupones disponibles. Cada cupón asocia un código a una
 * estrategia de descuento (ver `pricing.js`) y una descripción opcional.
 *
 * Es inyectable en el carrito (`new Cart({ couponBook })`), de modo que la
 * procedencia de los cupones (base de datos, API, configuración...) es
 * irrelevante para el núcleo.
 */
export class CouponBook {
  #coupons = new Map();

  /**
   * Registra un cupón.
   * @param {string} code
   * @param {{ description?: string, discount: Function }} definition
   * @returns {CouponBook} this (permite encadenar).
   */
  register(code, { description = '', discount } = {}) {
    if (typeof discount !== 'function') {
      throw new TypeError('La definición del cupón requiere una estrategia "discount"');
    }
    const normalized = normalizeCouponCode(code);
    this.#coupons.set(normalized, Object.freeze({ code: normalized, description, discount }));
    return this;
  }

  /** @param {string} code */
  has(code) {
    return this.#coupons.has(normalizeCouponCode(code));
  }

  /** @param {string} code */
  get(code) {
    return this.#coupons.get(normalizeCouponCode(code));
  }

  get size() {
    return this.#coupons.size;
  }
}
