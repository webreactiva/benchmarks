import { ValidationError } from './errors.js';

/**
 * Motor de precios basado en estrategias.
 *
 * Pipeline de cálculo:
 *   subtotal -> descuento (cupón) -> envío -> impuestos -> total
 *
 * Cada etapa es una estrategia `(contexto) => céntimos`, por lo que se puede
 * sustituir cualquier regla de negocio sin tocar el resto del sistema.
 *
 * Contexto que reciben las estrategias:
 * - descuento: { lines, subtotalCents }
 * - envío:    { lines, subtotalCents, discountCents, netSubtotalCents }
 * - impuestos:{ lines, subtotalCents, discountCents, netSubtotalCents, shippingCents }
 *
 * Todas las estrategias devuelven céntimos; el motor las sanea (sin negativos,
 * sin NaN) y recorta el descuento para que nunca supere el subtotal.
 */

export class PricingEngine {
  #tax;
  #shipping;

  /**
   * @param {{ tax?: Function, shipping?: Function }} [options]
   */
  constructor({ tax = noTax, shipping = freeShipping } = {}) {
    if (typeof tax !== 'function') throw new TypeError('La estrategia "tax" debe ser una función');
    if (typeof shipping !== 'function') throw new TypeError('La estrategia "shipping" debe ser una función');
    this.#tax = tax;
    this.#shipping = shipping;
  }

  /**
   * Calcula el desglose completo del carrito.
   *
   * @param {Array<object>} items - Líneas del carrito (productId, name, unitPriceCents, quantity, options).
   * @param {{ discount?: Function | null }} [options] - Estrategia de descuento activa (p. ej. el cupón aplicado).
   * @returns {Readonly<object>} Desglose con líneas y totales en céntimos.
   */
  compute(items, { discount = null } = {}) {
    if (discount !== null && typeof discount !== 'function') {
      throw new TypeError('La estrategia "discount" debe ser una función');
    }

    const lines = Object.freeze(
      items.map((item) =>
        Object.freeze({
          key: item.key,
          productId: item.productId,
          name: item.name,
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
          options: item.options,
          lineTotalCents: item.unitPriceCents * item.quantity,
        })
      )
    );

    const subtotalCents = lines.reduce((sum, line) => sum + line.lineTotalCents, 0);
    const baseContext = Object.freeze({ lines, subtotalCents });

    const discountCents = discount
      ? saneCents(discount(baseContext), subtotalCents)
      : 0;
    const netSubtotalCents = subtotalCents - discountCents;

    // Un carrito vacío no paga envío.
    const shippingCents =
      lines.length > 0
        ? saneCents(this.#shipping({ ...baseContext, discountCents, netSubtotalCents }))
        : 0;
    const taxCents = saneCents(
      this.#tax({ ...baseContext, discountCents, netSubtotalCents, shippingCents })
    );

    return Object.freeze({
      lines,
      subtotalCents,
      discountCents,
      netSubtotalCents,
      shippingCents,
      taxCents,
      totalCents: netSubtotalCents + shippingCents + taxCents,
    });
  }
}

/** Sanea un importe devuelto por una estrategia: céntimos enteros en [0, max]. */
function saneCents(value, max = Number.MAX_SAFE_INTEGER) {
  const cents = Number(value);
  if (!Number.isFinite(cents) || cents <= 0) return 0;
  return Math.min(Math.round(cents), max);
}

/* ------------------------------------------------------------------ */
/* Estrategias de descuento (cupones)                                   */
/* ------------------------------------------------------------------ */

/**
 * Descuento porcentual sobre el subtotal.
 * @param {number} percent - Porcentaje en [0, 100].
 */
export function percentageDiscount(percent) {
  const pct = Number(percent);
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
    throw new ValidationError(`El porcentaje de descuento debe estar entre 0 y 100, recibido: ${percent}`);
  }
  return ({ subtotalCents }) => Math.round((subtotalCents * pct) / 100);
}

/**
 * Descuento de cantidad fija (en céntimos). El motor lo recorta al subtotal.
 * @param {number} amountCents
 */
export function fixedDiscount(amountCents) {
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    throw new ValidationError(`La cantidad fija de descuento debe ser un entero >= 0, recibido: ${amountCents}`);
  }
  return () => amountCents;
}

/* ------------------------------------------------------------------ */
/* Estrategias de envío                                                 */
/* ------------------------------------------------------------------ */

/** Envío gratuito. */
export function freeShipping() {
  return 0;
}

/**
 * Tarifa plana de envío.
 * @param {number} amountCents
 */
export function flatShipping(amountCents) {
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    throw new ValidationError(`La tarifa de envío debe ser un entero >= 0, recibido: ${amountCents}`);
  }
  return () => amountCents;
}

/**
 * Envío gratuito a partir de un umbral (sobre el subtotal con descuento);
 * por debajo del umbral se aplica una tarifa plana.
 * @param {number} thresholdCents
 * @param {number} feeBelowThresholdCents
 */
export function freeShippingOver(thresholdCents, feeBelowThresholdCents) {
  if (!Number.isInteger(thresholdCents) || thresholdCents < 0) {
    throw new ValidationError(`El umbral de envío debe ser un entero >= 0, recibido: ${thresholdCents}`);
  }
  if (!Number.isInteger(feeBelowThresholdCents) || feeBelowThresholdCents < 0) {
    throw new ValidationError(`La tarifa bajo umbral debe ser un entero >= 0, recibido: ${feeBelowThresholdCents}`);
  }
  return ({ netSubtotalCents }) => (netSubtotalCents >= thresholdCents ? 0 : feeBelowThresholdCents);
}

/* ------------------------------------------------------------------ */
/* Estrategias de impuestos                                              */
/* ------------------------------------------------------------------ */

/** Sin impuestos (valor por defecto). */
export function noTax() {
  return 0;
}

/**
 * Impuesto porcentual sobre la base imponible.
 * @param {number} ratePercent - Tipo impositivo (p. ej. 21 para el 21 %).
 * @param {{ includeShipping?: boolean }} [options] - Si la base incluye el envío.
 */
export function percentageTax(ratePercent, { includeShipping = false } = {}) {
  const rate = Number(ratePercent);
  if (!Number.isFinite(rate) || rate < 0) {
    throw new ValidationError(`El tipo impositivo debe ser >= 0, recibido: ${ratePercent}`);
  }
  return ({ netSubtotalCents, shippingCents }) =>
    Math.round(((netSubtotalCents + (includeShipping ? shippingCents : 0)) * rate) / 100);
}
