import type {
  Cart,
  CartTotals,
  CartView,
  Coupon,
  PricedLine,
  Product,
  Sku,
} from './types.js';
import { applyBasisPoints } from './money.js';
import type { CartRules } from './cart.js';

/**
 * Reparte `total` entre `weights` de forma proporcional usando el método del
 * resto mayor: la suma de las partes es EXACTAMENTE `total` (sin céntimos
 * perdidos por redondeo). Se usa para imputar el descuento por línea antes
 * de aplicar el IVA de cada producto.
 */
export function allocateProportionally(total: number, weights: readonly number[]): number[] {
  if (total <= 0 || weights.length === 0) return weights.map(() => 0);
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return weights.map(() => 0);

  const exact = weights.map((w) => (total * w) / sum);
  const result = exact.map((v) => Math.floor(v));
  let remainder = total - result.reduce((a, b) => a + b, 0);

  const byFraction = exact
    .map((v, i) => ({ i, fraction: v - Math.floor(v) }))
    .sort((a, b) => b.fraction - a.fraction || a.i - b.i);

  for (let k = 0; remainder > 0 && k < byFraction.length; k++, remainder--) {
    const idx = byFraction[k]!.i;
    result[idx] = result[idx]! + 1;
  }
  return result;
}

export interface PricingInput {
  readonly cart: Cart;
  /** Mapa SKU -> producto (o null si dejó de existir). Resuelto en servidor. */
  readonly products: Readonly<Record<Sku, Product | null>>;
  readonly coupon: Coupon | null;
  readonly rules: CartRules;
}

export interface PricingResult {
  readonly view: CartView;
  readonly totals: CartTotals;
}

/**
 * Calcula precios y totales. Regla de oro: el carrito sólo guarda SKU +
 * cantidad; el precio SIEMPRE se resuelve desde el catálogo en el momento de
 * la lectura. Así una réplica nunca sirve un precio manipulado por el cliente
 * y los cambios de tarifa se reflejan al instante.
 */
export function priceCart(input: PricingInput): PricingResult {
  const { cart, products, coupon, rules } = input;
  const warnings: string[] = [];
  const items: PricedLine[] = [];
  const eligible: { line: PricedLine; product: Product; subtotal: number }[] = [];

  for (const line of Object.values(cart.lines)) {
    const product = products[line.sku] ?? null;
    const snapshot = line.unitPriceSnapshotMinor;

    if (!product) {
      warnings.push(`${line.sku} ya no está en el catálogo y se excluye del total`);
      items.push({
        sku: line.sku,
        name: line.sku,
        quantity: line.quantity,
        unitPriceMinor: 0,
        unitPriceSnapshotMinor: snapshot,
        lineSubtotalMinor: 0,
        priceChanged: false,
        available: false,
        maxQuantityPerCart: 0,
        issue: 'unavailable',
      });
      continue;
    }

    const overLimit = line.quantity > product.maxQuantityPerCart;
    const issue = !product.available ? 'unavailable' : overLimit ? 'over_limit' : null;
    const priceChanged = snapshot !== null && snapshot !== product.unitPriceMinor;
    const lineSubtotalMinor = product.unitPriceMinor * line.quantity;

    if (priceChanged) {
      warnings.push(`El precio de ${line.sku} cambió desde que se añadió al carrito`);
    }
    if (issue === 'unavailable') {
      warnings.push(`${line.sku} no está disponible y se excluye del total`);
    } else if (issue === 'over_limit') {
      warnings.push(`La cantidad de ${line.sku} supera el límite actual y se excluye del total`);
    }

    const priced: PricedLine = {
      sku: line.sku,
      name: product.name,
      quantity: line.quantity,
      unitPriceMinor: product.unitPriceMinor,
      unitPriceSnapshotMinor: snapshot,
      lineSubtotalMinor,
      priceChanged,
      available: product.available,
      maxQuantityPerCart: product.maxQuantityPerCart,
      issue,
    };
    items.push(priced);
    if (issue === null) eligible.push({ line: priced, product, subtotal: lineSubtotalMinor });
  }

  items.sort((a, b) => a.sku.localeCompare(b.sku));
  const subtotalMinor = eligible.reduce((sum, e) => sum + e.subtotal, 0);

  // --- Descuento -----------------------------------------------------------
  let discountMinor = 0;
  if (cart.couponCode) {
    if (!coupon) {
      warnings.push(`El cupón ${cart.couponCode} ya no es válido`);
    } else if (!coupon.active || coupon.currency !== cart.currency) {
      warnings.push(`El cupón ${cart.couponCode} no es aplicable a este carrito`);
    } else if (subtotalMinor < coupon.minSubtotalMinor) {
      warnings.push(
        `El cupón ${cart.couponCode} requiere un subtotal mínimo de ${coupon.minSubtotalMinor}`,
      );
    } else {
      discountMinor =
        coupon.kind === 'percentage'
          ? applyBasisPoints(subtotalMinor, coupon.value)
          : Math.min(coupon.value, subtotalMinor);
      discountMinor = Math.min(discountMinor, subtotalMinor);
    }
  }

  const allocation = allocateProportionally(
    discountMinor,
    eligible.map((e) => e.subtotal),
  );

  // --- Impuestos por línea (cada producto puede tener un tipo distinto) ------
  let taxMinor = 0;
  let shippingMinor = 0;
  eligible.forEach((e, i) => {
    const taxableBase = e.subtotal - (allocation[i] ?? 0);
    taxMinor += applyBasisPoints(taxableBase, e.product.taxRateBps);
  });

  // --- Envío -----------------------------------------------------------------
  if (eligible.length > 0) {
    const afterDiscount = subtotalMinor - discountMinor;
    shippingMinor =
      afterDiscount >= rules.freeShippingThresholdMinor ? 0 : rules.shippingFlatMinor;
  }

  const grandTotalMinor = subtotalMinor - discountMinor + taxMinor + shippingMinor;
  const totals: CartTotals = {
    subtotalMinor,
    discountMinor,
    taxMinor,
    shippingMinor,
    grandTotalMinor,
    currency: cart.currency,
  };

  const view: CartView = {
    id: cart.id,
    ownerKind: cart.owner.kind,
    currency: cart.currency,
    items,
    totals,
    couponCode: cart.couponCode,
    version: cart.version,
    updatedAt: cart.updatedAt,
    expiresAt: cart.expiresAt,
    warnings,
  };

  return { view, totals };
}
