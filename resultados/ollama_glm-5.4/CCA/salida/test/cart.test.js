import test from 'node:test';
import assert from 'node:assert/strict';

import {
  Cart,
  CartEvents,
  CouponBook,
  InMemoryStorageAdapter,
  PricingEngine,
  createProduct,
  formatCents,
  toCents,
  fixedDiscount,
  flatShipping,
  freeShippingOver,
  percentageDiscount,
  percentageTax,
} from '../src/index.js';
import { CouponError } from '../src/errors.js';
import { LineNotFoundError } from '../src/errors.js';
import { OutOfStockError } from '../src/errors.js';
import { StateError } from '../src/errors.js';
import { ValidationError } from '../src/errors.js';

const tee = createProduct({ id: 'tee', name: 'Camiseta', priceCents: 1999 });
const mug = createProduct({ id: 'mug', name: 'Taza', priceCents: 895 });

function makeCouponBook() {
  return new CouponBook()
    .register('VERANO10', { description: '10% de descuento', discount: percentageDiscount(10) })
    .register('BIENVENIDA5', { description: '5€ de descuento', discount: fixedDiscount(500) });
}

test('add acumula cantidades del mismo producto y congela el precio', () => {
  const cart = new Cart();
  cart.add(tee, 2);
  const merged = cart.add(tee, 3);

  assert.equal(merged.quantity, 5);
  assert.equal(merged.unitPriceCents, 1999);
  assert.equal(cart.size, 1);
  assert.equal(cart.totalQuantity, 5);
  assert.equal(cart.getTotals().subtotalCents, 5 * 1999);
  assert.ok(Object.isFrozen(merged));
});

test('add valida la cantidad y el producto', () => {
  const cart = new Cart();
  assert.throws(() => cart.add(tee, 0), ValidationError);
  assert.throws(() => cart.add(tee, -2), ValidationError);
  assert.throws(() => cart.add(tee, 1.5), ValidationError);
  assert.throws(() => cart.add({ id: 'x' }, 1), ValidationError);
  assert.throws(() => cart.add({ id: 'x', name: 'X', priceCents: 12.5 }, 1), ValidationError);
  assert.throws(() => cart.add({ id: 'x', name: 'X', priceCents: -1 }, 1), ValidationError);
  assert.throws(() => cart.add(null, 1), ValidationError);
});

test('options crean líneas distintas y el orden de las claves no importa', () => {
  const cart = new Cart();
  const a = cart.add(tee, 1, { talla: 'M', color: 'negro' });
  const b = cart.add(tee, 1, { color: 'negro', talla: 'M' });
  const c = cart.add(tee, 1, { talla: 'L', color: 'negro' });

  assert.equal(a.key, b.key);
  assert.equal(cart.size, 2);
  assert.equal(cart.getItem(a.key).quantity, 2);
  assert.notEqual(a.key, c.key);
  assert.deepEqual(c.options, { talla: 'L', color: 'negro' });

  assert.throws(() => cart.add(tee, 1, { talla: { ancho: 2 } }), ValidationError);
  assert.throws(() => cart.add(tee, 1, ['M']), ValidationError);
});

test('updateQuantity actualiza, elimina al llegar a 0 y valida', () => {
  const cart = new Cart();
  const item = cart.add(tee, 2);
  const key = item.key;

  const updated = cart.updateQuantity(key, 4);
  assert.equal(updated.quantity, 4);
  assert.equal(cart.totalQuantity, 4);

  assert.throws(() => cart.updateQuantity(key, -1), ValidationError);
  assert.throws(() => cart.updateQuantity(key, 1.5), ValidationError);

  assert.equal(cart.updateQuantity(key, 0), null);
  assert.equal(cart.isEmpty, true);

  assert.throws(() => cart.updateQuantity('inexistente', 1), LineNotFoundError);
});

test('removeItem elimina la línea', () => {
  const cart = new Cart();
  const item = cart.add(mug, 1);
  const removed = cart.removeItem(item.key);
  assert.equal(removed.key, item.key);
  assert.equal(cart.isEmpty, true);
  assert.throws(() => cart.removeItem(item.key), LineNotFoundError);
});

test('clear vacía líneas y cupón', () => {
  const cart = new Cart({ couponBook: makeCouponBook() });
  cart.add(tee, 1);
  cart.applyCoupon('VERANO10');
  cart.clear();

  assert.equal(cart.isEmpty, true);
  assert.equal(cart.couponCode, null);
  assert.equal(cart.getTotals().totalCents, 0);
});

test('cupón porcentual: normaliza el código y aplica el descuento', () => {
  const cart = new Cart({ couponBook: makeCouponBook() });
  cart.add(tee, 2); // 3998
  cart.add(mug, 1); // 895
  cart.applyCoupon('  verano10  ');

  assert.equal(cart.couponCode, 'VERANO10');
  assert.equal(cart.couponDescription, '10% de descuento');

  const totals = cart.getTotals();
  assert.equal(totals.subtotalCents, 4893);
  assert.equal(totals.discountCents, 489); // 489.3 redondeado
  assert.equal(totals.netSubtotalCents, 4404);
  assert.equal(totals.totalCents, 4404);

  cart.removeCoupon();
  assert.equal(cart.couponCode, null);
  assert.equal(cart.getTotals().totalCents, 4893);
  // Idempotente
  cart.removeCoupon();
  assert.equal(cart.couponCode, null);
});

test('cupón de cantidad fija: descuenta y se recorta al subtotal', () => {
  const cart = new Cart({ couponBook: makeCouponBook() });
  cart.add(mug, 1); // 895
  cart.applyCoupon('BIENVENIDA5');

  let totals = cart.getTotals();
  assert.equal(totals.discountCents, 500);
  assert.equal(totals.totalCents, 395);

  // Si el cupón supera el subtotal, se recorta (el total nunca es negativo).
  const barato = new Cart({ couponBook: makeCouponBook() });
  barato.add({ id: 'iman', name: 'Imán', priceCents: 300 }, 1);
  barato.applyCoupon('BIENVENIDA5');
  totals = barato.getTotals();
  assert.equal(totals.discountCents, 300);
  assert.equal(totals.totalCents, 0);
});

test('cupones desconocidos o sin catálogo lanzan CouponError', () => {
  const cart = new Cart({ couponBook: makeCouponBook() });
  assert.throws(() => cart.applyCoupon('NOEXISTE'), CouponError);

  const sinCatalogo = new Cart();
  assert.throws(() => sinCatalogo.applyCoupon('VERANO10'), CouponError);
  assert.throws(() => cart.applyCoupon('   '), ValidationError);
});

test('impuestos y envío configurables en el motor de precios', () => {
  const pricing = new PricingEngine({
    tax: percentageTax(21),
    shipping: freeShippingOver(5000, 590),
  });
  const cart = new Cart({ pricing, couponBook: makeCouponBook() });
  cart.add(tee, 2); // 3998
  cart.add(mug, 1); // 895
  cart.applyCoupon('VERANO10');

  const totals = cart.getTotals();
  assert.equal(totals.subtotalCents, 4893);
  assert.equal(totals.discountCents, 489);
  assert.equal(totals.netSubtotalCents, 4404);
  assert.equal(totals.shippingCents, 590); // 4404 < 5000
  assert.equal(totals.taxCents, 925); // 21% de 4404 = 924.84
  assert.equal(totals.totalCents, 4404 + 590 + 925);
});

test('envío gratuito al superar el umbral', () => {
  const pricing = new PricingEngine({ shipping: freeShippingOver(5000, 590) });
  const cart = new Cart({ pricing });
  cart.add(tee, 3); // 5997

  assert.equal(cart.getTotals().shippingCents, 0);

  const otro = new Cart({ pricing });
  otro.add(tee, 2); // 3998
  assert.equal(otro.getTotals().shippingCents, 590);
});

test('stockService bloquea operaciones por encima del stock disponible', () => {
  const stockService = { getAvailableQuantity: (productId) => (productId === 'tee' ? 5 : null) };
  const cart = new Cart({ stockService });

  cart.add(tee, 3);
  assert.throws(() => cart.add(tee, 3), OutOfStockError); // 6 > 5

  const key = cart.items[0].key;
  assert.throws(() => cart.updateQuantity(key, 6), OutOfStockError);
  cart.updateQuantity(key, 2); // válido
  assert.equal(cart.totalQuantity, 2);

  // Stock desconocido (null): sin límite
  cart.add(mug, 100);
  assert.equal(cart.getItem(mug.id).quantity, 100);
});

test('eventos de mutación y aislamiento de errores de listeners', () => {
  const cart = new Cart({ couponBook: makeCouponBook() });
  const events = [];
  cart.on(CartEvents.ITEM_ADDED, ({ item }) => events.push(['added', item.productId]));
  cart.on(CartEvents.ITEM_UPDATED, ({ previousQuantity, item }) =>
    events.push(['updated', previousQuantity, item.quantity])
  );
  cart.on(CartEvents.ITEM_REMOVED, ({ item }) => events.push(['removed', item.productId]));
  cart.on(CartEvents.COUPON_APPLIED, ({ code }) => events.push(['coupon', code]));
  cart.on(CartEvents.CLEARED, () => events.push(['cleared']));

  cart.add(tee, 1);
  cart.add(tee, 2);
  cart.applyCoupon('VERANO10');
  cart.removeItem(cart.items[0].key);
  cart.clear();

  assert.deepEqual(events, [
    ['added', 'tee'],
    ['updated', 1, 3],
    ['coupon', 'VERANO10'],
    ['removed', 'tee'],
    ['cleared'],
  ]);

  // Un listener que lanza no interrumpe la operación ni a otros listeners.
  const errors = [];
  const cart2 = new Cart();
  cart2.on(CartEvents.ERROR, ({ event, error }) => errors.push([event, error.message]));
  let called = 0;
  cart2.on(CartEvents.ITEM_ADDED, () => {
    called += 1;
  });
  cart2.on(CartEvents.ITEM_ADDED, () => {
    throw new Error('fallo en listener');
  });
  cart2.on(CartEvents.ITEM_ADDED, () => {
    called += 1;
  });
  cart2.add(mug, 1);

  assert.equal(called, 2);
  assert.deepEqual(errors, [['item:added', 'fallo en listener']]);
});
