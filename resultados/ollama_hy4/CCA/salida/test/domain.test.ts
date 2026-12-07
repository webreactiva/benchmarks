import test from 'node:test';
import assert from 'node:assert/strict';
import type { Cart } from '../src/domain/types.js';
import { DomainError } from '../src/domain/errors.js';
import {
  addItem,
  applyCoupon,
  clear,
  createCart,
  DEFAULT_CART_RULES,
  mergeCarts,
  removeCoupon,
  removeItem,
  setQuantity,
  totalQuantity,
  type CartRules,
  type ProductSnapshot,
} from '../src/domain/cart.js';

const NOW = 1_700_000_000_000;
const rules: CartRules = DEFAULT_CART_RULES;

function makeCart(overrides: Partial<Cart> = {}, r: CartRules = rules): Cart {
  return {
    ...createCart({
      id: 'c1',
      owner: { kind: 'guest', guestId: 'g1' },
      currency: 'EUR',
      guestSecretHash: null,
      now: NOW,
      rules: r,
    }),
    ...overrides,
  };
}

function product(overrides: Partial<ProductSnapshot> = {}): ProductSnapshot {
  return {
    sku: 'SKU-A',
    unitPriceMinor: 1_000,
    currency: 'EUR',
    available: true,
    maxQuantityPerCart: 10,
    ...overrides,
  };
}

/** Construye líneas sin pasar por validación (para tests de precios/merge). */
function withLines(cart: Cart, ...entries: [string, number][]): Cart {
  const lines: Record<string, Cart['lines'][string]> = { ...cart.lines };
  for (const [sku, quantity] of entries) {
    lines[sku] = {
      sku,
      quantity,
      addedAt: NOW,
      updatedAt: NOW,
      unitPriceSnapshotMinor: 1_000,
    };
  }
  return { ...cart, lines };
}

function assertCode(fn: () => unknown, code: string): void {
  assert.throws(fn, (error: unknown) => {
    assert.ok(error instanceof DomainError, `se esperaba DomainError: ${String(error)}`);
    assert.equal(error.code, code);
    return true;
  });
}

test('addItem acumula cantidades, conserva el precio del primer alta y es inmutable', () => {
  const original = makeCart();
  const first = addItem(original, product(), 2, NOW, rules);
  const second = addItem(first, product({ unitPriceMinor: 1_500 }), 3, NOW + 1, rules);

  assert.deepEqual(original.lines, {}, 'el estado original no se muta');
  assert.equal(original.version, 1);
  assert.equal(first.version, 2);
  assert.equal(second.version, 3);
  assert.equal(second.lines['SKU-A']?.quantity, 5);
  assert.equal(second.lines['SKU-A']?.unitPriceSnapshotMinor, 1_000);
  assert.equal(second.expiresAt, NOW + 1 + rules.ttlMs, 'el TTL se renueva en cada escritura');
  assert.equal(totalQuantity(second), 5);
});

test('addItem valida cantidad, disponibilidad, divisa y límites', () => {
  const empty = makeCart();
  assertCode(() => addItem(empty, product(), 0, NOW, rules), 'VALIDATION_ERROR');
  assertCode(() => addItem(empty, product({ available: false }), 1, NOW, rules), 'PRODUCT_UNAVAILABLE');
  assertCode(() => addItem(empty, product({ currency: 'USD' }), 1, NOW, rules), 'CURRENCY_MISMATCH');
  assertCode(() => addItem(empty, product(), 11, NOW, rules), 'QUANTITY_LIMIT');
  assertCode(() => addItem(empty, product({ maxQuantityPerCart: 100 }), 100, NOW, rules), 'QUANTITY_LIMIT');

  const withA = addItem(empty, product({ sku: 'SKU-A' }), 1, NOW, rules);
  const tight = { ...rules, maxLines: 1 };
  assertCode(() => addItem(withA, product({ sku: 'SKU-B' }), 1, NOW, tight), 'CART_LIMIT');
});

test('setQuantity(0) elimina; removeItem y clear son idempotentes', () => {
  const withA = addItem(makeCart(), product(), 4, NOW, rules);
  assert.equal(setQuantity(withA, product(), 0, NOW, rules).lines['SKU-A'], undefined);
  assert.equal(setQuantity(withA, product(), 3, NOW, rules).lines['SKU-A']?.quantity, 3);
  assert.strictEqual(removeItem(withA, 'SKU-INEIXISTENTE', NOW, rules), withA);
  assert.strictEqual(clear(makeCart(), NOW, rules).id, 'c1');
  assert.strictEqual(clear(makeCart(), NOW, rules).version, 1);
});

test('cupón: aplicar dos veces no genera nueva versión; quitar sí', () => {
  const c = makeCart();
  const withCoupon = applyCoupon(c, 'WELCOME10', NOW, rules);
  assert.equal(withCoupon.couponCode, 'WELCOME10');
  assert.strictEqual(applyCoupon(withCoupon, 'WELCOME10', NOW, rules), withCoupon);
  assert.equal(removeCoupon(withCoupon, NOW, rules).couponCode, null);
});

test('mergeCarts suma cantidades, recorta al máximo y conserva el cupón del destino', () => {
  const target = applyCoupon(addItem(makeCart({ id: 'user' }), product(), 2, NOW, rules), 'SAVE500', NOW, rules);
  const source = addItem(makeCart({ id: 'guest' }), product(), 3, NOW, rules);
  const sourceB = addItem(source, product({ sku: 'SKU-B', unitPriceMinor: 500 }), 1, NOW, rules);

  const { cart, warnings } = mergeCarts(
    target,
    sourceB,
    { 'SKU-A': product(), 'SKU-B': product({ sku: 'SKU-B', unitPriceMinor: 500 }) },
    NOW,
    rules,
  );
  assert.equal(cart.lines['SKU-A']?.quantity, 5);
  assert.equal(cart.lines['SKU-B']?.quantity, 1);
  assert.equal(cart.couponCode, 'SAVE500');
  assert.equal(cart.id, 'user');
  assert.equal(cart.version, target.version + 1);
  assert.deepEqual(warnings, []);
});

test('mergeCarts omite líneas no válidas con avisos y nunca pierde el contenido válido', () => {
  const target = makeCart({ id: 'user' });
  const source = withLines(
    makeCart({ id: 'guest' }),
    ['SKU-GONE', 2],
    ['SKU-OFF', 1],
    ['SKU-A', 99],
  );

  const { cart, warnings } = mergeCarts(
    target,
    source,
    {
      'SKU-GONE': null,
      'SKU-OFF': product({ sku: 'SKU-OFF', available: false }),
      'SKU-A': product({ maxQuantityPerCart: 3 }),
    },
    NOW,
    rules,
  );
  assert.equal(cart.lines['SKU-GONE'], undefined);
  assert.equal(cart.lines['SKU-OFF'], undefined);
  assert.equal(cart.lines['SKU-A']?.quantity, 3);
  assert.equal(warnings.length, 3);
});
