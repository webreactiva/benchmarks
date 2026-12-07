import test from 'node:test';
import assert from 'node:assert/strict';
import type { Cart, Coupon, Product } from '../src/domain/types.js';
import {
  addItem,
  applyCoupon,
  createCart,
  DEFAULT_CART_RULES,
  type ProductSnapshot,
} from '../src/domain/cart.js';
import { priceCart } from '../src/domain/pricing.js';

const NOW = 1_700_000_000_000;
const rules = DEFAULT_CART_RULES;

const PRODUCTS: Record<string, Product> = {
  'SKU-TSHIRT': {
    sku: 'SKU-TSHIRT',
    name: 'Camiseta',
    unitPriceMinor: 1_990,
    currency: 'EUR',
    available: true,
    maxQuantityPerCart: 10,
    taxRateBps: 2_100,
  },
  'SKU-BOOK': {
    sku: 'SKU-BOOK',
    name: 'Libro',
    unitPriceMinor: 3_500,
    currency: 'EUR',
    available: true,
    maxQuantityPerCart: 5,
    taxRateBps: 400,
  },
  'SKU-MUG': {
    sku: 'SKU-MUG',
    name: 'Taza',
    unitPriceMinor: 1_250,
    currency: 'EUR',
    available: true,
    maxQuantityPerCart: 20,
    taxRateBps: 2_100,
  },
  'SKU-SOLDOUT': {
    sku: 'SKU-SOLDOUT',
    name: 'Agotado',
    unitPriceMinor: 9_900,
    currency: 'EUR',
    available: false,
    maxQuantityPerCart: 2,
    taxRateBps: 2_100,
  },
};

const COUPONS: Record<string, Coupon> = {
  WELCOME10: {
    code: 'WELCOME10',
    kind: 'percentage',
    value: 1_000,
    minSubtotalMinor: 0,
    currency: 'EUR',
    active: true,
  },
  SAVE500: {
    code: 'SAVE500',
    kind: 'fixed',
    value: 500,
    minSubtotalMinor: 2_000,
    currency: 'EUR',
    active: true,
  },
  EXPIRED: {
    code: 'EXPIRED',
    kind: 'percentage',
    value: 5_000,
    minSubtotalMinor: 0,
    currency: 'EUR',
    active: false,
  },
};

function snapshot(p: Product): ProductSnapshot {
  return {
    sku: p.sku,
    unitPriceMinor: p.unitPriceMinor,
    currency: p.currency,
    available: p.available,
    maxQuantityPerCart: p.maxQuantityPerCart,
  };
}

function emptyCart(): Cart {
  return createCart({
    id: 'c1',
    owner: { kind: 'guest', guestId: 'g1' },
    currency: 'EUR',
    guestSecretHash: null,
    now: NOW,
    rules,
  });
}

function cartWith(...entries: [Product, number][]): Cart {
  return entries.reduce(
    (cart, [p, qty]) => addItem(cart, snapshot(p), qty, NOW, rules),
    emptyCart(),
  );
}

/** Líneas construidas directamente: permite preciar productos retirados/agotados. */
function cartWithRawLines(...entries: [string, number][]): Cart {
  return {
    ...emptyCart(),
    lines: Object.fromEntries(
      entries.map(([sku, quantity]) => [
        sku,
        { sku, quantity, addedAt: NOW, updatedAt: NOW, unitPriceSnapshotMinor: 9_900 },
      ]),
    ),
  };
}

function price(cart: Cart, products: Record<string, Product> = PRODUCTS) {
  return priceCart({
    cart,
    products,
    coupon: cart.couponCode ? COUPONS[cart.couponCode] ?? null : null,
    rules,
  }).view;
}

test('totales con IVA por producto y envío gratuito por umbral', () => {
  const view = price(cartWith([PRODUCTS['SKU-TSHIRT']!, 2], [PRODUCTS['SKU-BOOK']!, 1]));
  assert.equal(view.totals.subtotalMinor, 7_480);
  assert.equal(view.totals.discountMinor, 0);
  assert.equal(view.totals.taxMinor, 836 + 140);
  assert.equal(view.totals.shippingMinor, 0);
  assert.equal(view.totals.grandTotalMinor, 8_456);
  assert.equal(view.items.length, 2);
  assert.deepEqual(view.warnings, []);
});

test('cupón porcentual: el descuento se imputa por línea antes del IVA', () => {
  const cart = applyCoupon(
    cartWith([PRODUCTS['SKU-TSHIRT']!, 2], [PRODUCTS['SKU-BOOK']!, 1]),
    'WELCOME10',
    NOW,
    rules,
  );
  const view = price(cart);
  assert.equal(view.totals.discountMinor, 748);
  assert.equal(view.totals.taxMinor, 752 + 126); // 3.582*21 % y 3.150*4 %
  assert.equal(view.totals.shippingMinor, 0);
  assert.equal(view.totals.grandTotalMinor, 7_610);
});

test('cupón fijo: reparto proporcional exacto y umbral de subtotal', () => {
  const cart = applyCoupon(
    cartWith([PRODUCTS['SKU-TSHIRT']!, 2], [PRODUCTS['SKU-BOOK']!, 1]),
    'SAVE500',
    NOW,
    rules,
  );
  const view = price(cart);
  assert.equal(view.totals.discountMinor, 500);
  assert.equal(view.totals.taxMinor, 780 + 131);
  assert.equal(view.totals.grandTotalMinor, 7_891);

  const belowThreshold = applyCoupon(cartWith([PRODUCTS['SKU-MUG']!, 1]), 'SAVE500', NOW, rules);
  const below = price(belowThreshold);
  assert.equal(below.totals.discountMinor, 0);
  assert.ok(below.warnings.some((w) => w.includes('subtotal mínimo')));
});

test('envío con tarifa plana por debajo del umbral', () => {
  const view = price(cartWith([PRODUCTS['SKU-MUG']!, 1]));
  assert.equal(view.totals.subtotalMinor, 1_250);
  assert.equal(view.totals.taxMinor, 263); // 262,5 -> 263
  assert.equal(view.totals.shippingMinor, 495);
  assert.equal(view.totals.grandTotalMinor, 2_008);
});

test('el precio del catálogo manda: nunca se usa un precio enviado por el cliente', () => {
  const cart = cartWith([PRODUCTS['SKU-MUG']!, 1]);
  // Simulamos un payload manipulado que intenta fijar el precio unitario.
  const tampered = {
    ...cart,
    lines: {
      'SKU-MUG': {
        ...cart.lines['SKU-MUG']!,
        unitPriceMinor: 1,
        unitPriceSnapshotMinor: 1,
      },
    },
  } as unknown as Cart;
  assert.equal(price(tampered).totals.subtotalMinor, 1_250);

  const repriced = { ...PRODUCTS['SKU-MUG']!, unitPriceMinor: 2_000 };
  const view = price(cart, { 'SKU-MUG': repriced });
  assert.equal(view.totals.subtotalMinor, 2_000);
  assert.equal(view.items[0]?.priceChanged, true);
  assert.ok(view.warnings.some((w) => w.includes('cambió')));
});

test('productos retirados o no disponibles se excluyen del total con avisos', () => {
  missingProduct: {
    const cart = cartWith([PRODUCTS['SKU-MUG']!, 1]);
    const view = price(cart, {});
    assert.equal(view.totals.subtotalMinor, 0);
    assert.equal(view.items[0]?.issue, 'unavailable');
    assert.equal(view.totals.shippingMinor, 0);
    assert.ok(view.warnings.length > 0);
  }
  soldOut: {
    const cart = cartWithRawLines(['SKU-SOLDOUT', 2]);
    const view = price(cart);
    assert.equal(view.totals.subtotalMinor, 0);
    assert.equal(view.totals.grandTotalMinor, 0);
    assert.equal(view.items[0]?.issue, 'unavailable');
  }
});

test('cupón inactivo o inexistente no aplica descuento', () => {
  const cart = applyCoupon(cartWith([PRODUCTS['SKU-MUG']!, 2]), 'EXPIRED', NOW, rules);
  const view = price(cart);
  assert.equal(view.totals.discountMinor, 0);
  assert.ok(view.warnings.some((w) => w.includes('no es aplicable')));

  const unknown = applyCoupon(cartWith([PRODUCTS['SKU-MUG']!, 2]), 'NOEXISTE', NOW, rules);
  assert.equal(price(unknown).totals.discountMinor, 0);
});
