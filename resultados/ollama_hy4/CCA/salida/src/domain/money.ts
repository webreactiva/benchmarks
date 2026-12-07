/**
 * Dinero en unidades menores enteras (céntimos). Nunca se usan floats en el
 * dominio: evita errores de redondeo y hace que los totales sean reproducibles
 * en cualquier réplica del servicio.
 *
 * Nota de escalado: para importes que puedan superar Number.MAX_SAFE_INTEGER
 * el único cambio necesario es sustituir `number` por `bigint` en este módulo;
 * el resto del dominio depende únicamente de estas funciones.
 */

export type Currency = 'EUR' | 'USD' | 'GBP';

export interface Money {
  readonly amountMinor: number;
  readonly currency: Currency;
}

export const CURRENCIES: readonly Currency[] = ['EUR', 'USD', 'GBP'] as const;

export function isCurrency(value: unknown): value is Currency {
  return typeof value === 'string' && (CURRENCIES as readonly string[]).includes(value);
}

/** Puntos básicos: 10000 = 100 %, 2100 = 21 %, 125 = 1,25 %. */
export type BasisPoints = number;

export function money(amountMinor: number, currency: Currency): Money {
  assertSafeAmount(amountMinor);
  return { amountMinor, currency };
}

export function assertSafeAmount(amountMinor: number): void {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new RangeError(`Importe no válido (debe ser un entero seguro): ${amountMinor}`);
  }
}

function sameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new Error(`No se pueden mezclar divisas: ${a.currency} y ${b.currency}`);
  }
}

export function addMoney(a: Money, b: Money): Money {
  sameCurrency(a, b);
  return money(a.amountMinor + b.amountMinor, a.currency);
}

export function subtractMoney(a: Money, b: Money): Money {
  sameCurrency(a, b);
  return money(a.amountMinor - b.amountMinor, a.currency);
}

/** Cantidad entera por precio unitario entero. */
export function multiplyMoney(unit: Money, quantity: number): Money {
  if (!Number.isSafeInteger(quantity) || quantity < 0) {
    throw new RangeError(`Cantidad no válida: ${quantity}`);
  }
  return money(unit.amountMinor * quantity, unit.currency);
}

/** Redondeo "half away from zero" con aritmética entera (sin floats). */
export function applyBasisPoints(amountMinor: number, bps: BasisPoints): number {
  if (!Number.isSafeInteger(amountMinor) || !Number.isSafeInteger(bps)) {
    throw new RangeError('applyBasisPoints requiere enteros seguros');
  }
  const numerator = amountMinor * bps;
  if (!Number.isSafeInteger(numerator)) {
    throw new RangeError('Desbordamiento al aplicar el porcentaje');
  }
  const sign = numerator < 0 ? -1 : 1;
  const abs = Math.abs(numerator);
  return sign * Math.floor((abs + 5000) / 10000);
}

export function minMoney(a: Money, b: Money): Money {
  sameCurrency(a, b);
  return a.amountMinor <= b.amountMinor ? a : b;
}

export function zero(currency: Currency): Money {
  return money(0, currency);
}

/** Representación legible para logs/respuestas; no se usa para calcular. */
export function formatMoney(m: Money): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: m.currency,
  }).format(m.amountMinor / 100);
}
