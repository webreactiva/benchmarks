import { ValidationError } from './errors.js';

/**
 * Valida el contrato mínimo de un producto:
 * { id: string, name: string, priceCents: entero >= 0 }.
 * Se permiten campos adicionales (categoría, peso, imágenes...).
 *
 * @param {object} product
 * @returns {object} El mismo producto, ya validado.
 */
export function validateProduct(product) {
  if (product === null || typeof product !== 'object') {
    throw new ValidationError('El producto debe ser un objeto');
  }
  const { id, name, priceCents } = product;
  if (typeof id !== 'string' || id.trim() === '') {
    throw new ValidationError('El producto requiere un "id" no vacío');
  }
  if (typeof name !== 'string' || name.trim() === '') {
    throw new ValidationError('El producto requiere un "name" no vacío');
  }
  if (!Number.isInteger(priceCents) || priceCents < 0) {
    throw new ValidationError(
      `El producto "${id}" requiere "priceCents" entero >= 0, recibido: ${priceCents}`
    );
  }
  return product;
}

/**
 * Fábrica de productos inmutables.
 *
 * @param {{ id: string, name: string, priceCents: number } & object} data
 * @returns {Readonly<object>}
 */
export function createProduct(data) {
  validateProduct(data);
  return Object.freeze({ ...data });
}
