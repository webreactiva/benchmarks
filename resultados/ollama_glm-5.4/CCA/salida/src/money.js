import { ValidationError } from './errors.js';

/**
 * Convierte un importe en unidades de moneda (19.99) a céntimos enteros (1999).
 * El carrito trabaja siempre en céntimos para evitar errores de redondeo
 * propios de los números en coma flotante.
 *
 * @param {number|string} amount - Importe en unidades de moneda (p. ej. 19.99 o "19.99").
 * @returns {number} Céntimos (entero).
 */
export function toCents(amount) {
  const value = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(value)) {
    throw new ValidationError(`Importe inválido: ${String(amount)}`);
  }
  return Math.round(value * 100);
}

/**
 * Formatea céntimos como moneda legible.
 *
 * @param {number} cents - Importe en céntimos.
 * @param {{ currency?: string, locale?: string }} [options]
 * @returns {string}
 */
export function formatCents(cents, { currency = 'EUR', locale = 'es-ES' } = {}) {
  if (!Number.isInteger(cents)) {
    throw new ValidationError(`formatCents espera céntimos enteros, recibido: ${cents}`);
  }
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(cents / 100);
}
