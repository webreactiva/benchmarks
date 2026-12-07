import type { Cart, CartLine, CartOwner, Sku } from './types.js';
import type { Currency } from './money.js';
import {
  CartLimitError,
  CurrencyMismatchError,
  ProductUnavailableError,
  QuantityLimitError,
  ValidationError,
} from './errors.js';

/** Reglas de negocio inyectadas (configurables por entorno, sin constantes mágicas). */
export interface CartRules {
  readonly maxLines: number;
  readonly maxQuantityPerLine: number;
  readonly ttlMs: number;
  readonly freeShippingThresholdMinor: number;
  readonly shippingFlatMinor: number;
  readonly maxCasRetries: number;
}

export const DEFAULT_CART_RULES: CartRules = {
  maxLines: 100,
  maxQuantityPerLine: 99,
  ttlMs: 30 * 24 * 60 * 60 * 1000,
  freeShippingThresholdMinor: 5_000,
  shippingFlatMinor: 495,
  maxCasRetries: 8,
};

/** Vista mínima del producto que el dominio necesita para validar una línea. */
export interface ProductSnapshot {
  readonly sku: Sku;
  readonly unitPriceMinor: number;
  readonly currency: Currency;
  readonly available: boolean;
  readonly maxQuantityPerCart: number;
}

export function createCart(params: {
  id: string;
  owner: CartOwner;
  currency: Currency;
  guestSecretHash: string | null;
  now: number;
  rules: CartRules;
}): Cart {
  return {
    id: params.id,
    owner: params.owner,
    currency: params.currency,
    lines: {},
    couponCode: null,
    version: 1,
    createdAt: params.now,
    updatedAt: params.now,
    expiresAt: params.now + params.rules.ttlMs,
    guestSecretHash: params.guestSecretHash,
  };
}

export function isExpired(cart: Cart, now: number): boolean {
  return cart.expiresAt <= now;
}

export function lineCount(cart: Cart): number {
  return Object.keys(cart.lines).length;
}

export function totalQuantity(cart: Cart): number {
  return Object.values(cart.lines).reduce((sum, line) => sum + line.quantity, 0);
}

function assertPositiveInteger(quantity: number): void {
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    throw new ValidationError('La cantidad debe ser un entero positivo', { quantity });
  }
}

function assertProductUsable(cart: Cart, product: ProductSnapshot): void {
  if (!product.available) throw new ProductUnavailableError(product.sku);
  if (product.currency !== cart.currency) {
    throw new CurrencyMismatchError(cart.currency, product.currency);
  }
}

function effectiveMax(product: ProductSnapshot, rules: CartRules): number {
  return Math.min(rules.maxQuantityPerLine, product.maxQuantityPerCart);
}

function assertQuantity(sku: Sku, quantity: number, max: number): void {
  if (quantity > max) throw new QuantityLimitError(sku, max);
}

function assertLineRoom(cart: Cart, sku: Sku, rules: CartRules): void {
  if (!cart.lines[sku] && lineCount(cart) >= rules.maxLines) {
    throw new CartLimitError(rules.maxLines);
  }
}

function evolve(cart: Cart, lines: Readonly<Record<Sku, CartLine>>, now: number, rules: CartRules): Cart {
  return {
    ...cart,
    lines,
    version: cart.version + 1,
    updatedAt: now,
    expiresAt: now + rules.ttlMs,
  };
}

export function addItem(
  cart: Cart,
  product: ProductSnapshot,
  quantity: number,
  now: number,
  rules: CartRules,
): Cart {
  assertPositiveInteger(quantity);
  assertProductUsable(cart, product);
  assertLineRoom(cart, product.sku, rules);

  const existing = cart.lines[product.sku];
  const nextQuantity = (existing?.quantity ?? 0) + quantity;
  assertQuantity(product.sku, nextQuantity, effectiveMax(product, rules));

  const line: CartLine = {
    sku: product.sku,
    quantity: nextQuantity,
    addedAt: existing?.addedAt ?? now,
    updatedAt: now,
    // Sólo se captura el precio al crear la línea; es un dato informativo.
    unitPriceSnapshotMinor: existing?.unitPriceSnapshotMinor ?? product.unitPriceMinor,
  };
  return evolve(cart, { ...cart.lines, [product.sku]: line }, now, rules);
}

/** `quantity = 0` elimina la línea. */
export function setQuantity(
  cart: Cart,
  product: ProductSnapshot,
  quantity: number,
  now: number,
  rules: CartRules,
): Cart {
  if (!Number.isSafeInteger(quantity) || quantity < 0) {
    throw new ValidationError('La cantidad debe ser un entero >= 0', { quantity });
  }
  if (quantity === 0) return removeItem(cart, product.sku, now, rules);

  assertProductUsable(cart, product);
  assertLineRoom(cart, product.sku, rules);
  assertQuantity(product.sku, quantity, effectiveMax(product, rules));

  const existing = cart.lines[product.sku];
  const line: CartLine = {
    sku: product.sku,
    quantity,
    addedAt: existing?.addedAt ?? now,
    updatedAt: now,
    unitPriceSnapshotMinor: existing?.unitPriceSnapshotMinor ?? product.unitPriceMinor,
  };
  return evolve(cart, { ...cart.lines, [product.sku]: line }, now, rules);
}

export function removeItem(cart: Cart, sku: Sku, now: number, rules: CartRules): Cart {
  if (!cart.lines[sku]) return cart; // idempotente: no genera escritura ni evento
  const lines = { ...cart.lines };
  delete lines[sku];
  return evolve(cart, lines, now, rules);
}

export function clear(cart: Cart, now: number, rules: CartRules): Cart {
  if (lineCount(cart) === 0) return cart;
  return evolve(cart, {}, now, rules);
}

export function applyCoupon(cart: Cart, code: string, now: number, rules: CartRules): Cart {
  if (cart.couponCode === code) return cart; // idempotente
  return { ...evolve(cart, cart.lines, now, rules), couponCode: code };
}

export function removeCoupon(cart: Cart, now: number, rules: CartRules): Cart {
  if (cart.couponCode === null) return cart;
  return { ...evolve(cart, cart.lines, now, rules), couponCode: null };
}

export interface MergeResult {
  readonly cart: Cart;
  readonly warnings: readonly string[];
}

/**
 * Fusiona un carrito de invitado en el carrito del usuario.
 *
 * Es una operación PURA: el servicio precarga los productos y pasa el mapa,
 * de modo que la misma lógica se ejecuta igual en memoria, enRedis o en tests.
 * Las líneas no válidas se omiten (con aviso) en lugar de abortar el login:
 * nunca se pierde el contenido válido del carrito de invitado.
 */
export function mergeCarts(
  target: Cart,
  source: Cart,
  products: Readonly<Record<Sku, ProductSnapshot | null>>,
  now: number,
  rules: CartRules,
): MergeResult {
  const lines: Record<Sku, CartLine> = { ...target.lines };
  const warnings: string[] = [];
  let changed = false;

  for (const [sku, sourceLine] of Object.entries(source.lines)) {
    const product = products[sku];
    if (!product) {
      warnings.push(`Producto ${sku} ya no existe y no se fusionó`);
      continue;
    }
    if (!product.available || product.currency !== target.currency) {
      warnings.push(`Producto ${sku} no disponible y no se fusionó`);
      continue;
    }
    if (!lines[sku] && Object.keys(lines).length >= rules.maxLines) {
      warnings.push(`Límite de líneas alcanzado; ${sku} no se fusionó`);
      continue;
    }

    const existing = lines[sku];
    const max = effectiveMax(product, rules);
    const desired = (existing?.quantity ?? 0) + sourceLine.quantity;
    const quantity = Math.min(desired, max);
    if (desired > quantity) {
      warnings.push(`Cantidad de ${sku} limitada a ${max}`);
    }
    if (existing && existing.quantity === quantity) continue;

    lines[sku] = {
      sku,
      quantity,
      addedAt: existing?.addedAt ?? sourceLine.addedAt,
      updatedAt: now,
      unitPriceSnapshotMinor: existing?.unitPriceSnapshotMinor ?? sourceLine.unitPriceSnapshotMinor,
    };
    changed = true;
  }

  const couponCode = target.couponCode ?? source.couponCode;
  if (!changed && couponCode === target.couponCode) {
    return { cart: target, warnings };
  }
  const merged = evolve(target, lines, now, rules);
  return { cart: { ...merged, couponCode }, warnings };
}
