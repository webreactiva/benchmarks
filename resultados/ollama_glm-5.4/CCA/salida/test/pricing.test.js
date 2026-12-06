import test from 'node:test';
import assert from 'node:assert/strict';

import {
  Cart,
  CartEvents,
  CouponBook,
  InMemoryStorageAdapter,
  PricingEngine,
  createProduct,
  fixedDiscount,
  flatShipping,
  formatCents,
  percentageDiscount,
  percentageTax,
  toCents,
} from '../src/index.js';
import { StateError, ValidationError } from '../src/errors.js';

const tee = createProduct({ id: 'tee', name: 'Camiseta', priceCents: 1999 });
const mug = createProduct({ id: 'mug', name: 'Taza', priceCents: 895 });

function makeCouponBook() {
  return new CouponBook().register('VERANO10', {
    description: '10% de descuento',
    discount: percentageDiscount(10),
  });
}

test('toJSON y fromJSON hacen un recorrido completo del estado', () => {
  const pricing = new PricingEngine({ tax: percentageTax(21), shipping: flatShipping(590) });
  const cart = new Cart({ pricing, couponBook: makeCouponBook() });
  cart.add(tee, 2, { talla: 'M' });
  cart.add(mug, 1);
  cart.applyCoupon('VERANO10');

  const state = cart.toJSON();
  const revived = Cart.fromJSON(state, { pricing, couponBook: makeCouponBook() });

  assert.equal(revived.size, 2);
  assert.equal(revived.totalQuantity, 3);
  assert.equal(revived.couponCode, 'VERANO10');
  assert.equal(revived.items[0].quantity, 2);
  assert.equal(revived.items[0].options.talla, 'M');
  assert.deepEqual(revived.getTotals(), cart.getTotals());
});

test('fromJSON descarta entradas inválidas y rechaza versiones no soportadas', () => {
  const state = {
    version: 1,
    items: [
      { productId: 'tee', name: 'Camiseta', unitPriceCents: 1999, quantity: 2, options: {} },
      { productId: '', name: 'Roto', unitPriceCents: -5, quantity: 1 },
      'basura',
      null,
    ],
    couponCode: 'NOEXISTE',
  };

  const cart = Cart.fromJSON(state);
  assert.equal(cart.size, 1);
  assert.equal(cart.items[0].productId, 'tee');
  // Sin catálogo no se puede validar el cupón, pero se conserva el código.
  assert.equal(cart.couponCode, 'NOEXISTE');

  // Con catálogo, un cupón que ya no existe se descarta.
  const conCatalogo = Cart.fromJSON(state, { couponBook: makeCouponBook() });
  assert.equal(conCatalogo.couponCode, null);

  assert.throws(() => Cart.fromJSON({ version: 99, items: [] }), StateError);
  assert.throws(() => Cart.fromJSON(null), StateError);
});

test('persistencia: el carrito se restaura automáticamente del storage', async () => {
  const storage = new InMemoryStorageAdapter();
  const couponBook = makeCouponBook();

  const cart = new Cart({ storage, storageKey: 'test:cart', couponBook });
  cart.add(tee, 2);
  cart.add(mug, 1, { color: 'rojo' });
  cart.applyCoupon('verano10');
  await cart.flush();

  assert.ok(storage.getItem('test:cart'));
  assert.deepEqual(JSON.parse(storage.getItem('test:cart')).items.length, 2);

  const restored = new Cart({ storage, storageKey: 'test:cart', couponBook });
  assert.equal(restored.size, 2);
  assert.equal(restored.getItem('tee').quantity, 2);
  assert.equal(restored.getItem('mug::color=rojo').quantity, 1);
  assert.equal(restored.couponCode, 'VERANO10');
});

test('persistencia: initialState tiene prioridad sobre el storage', () => {
  const storage = new InMemoryStorageAdapter();
  storage.setItem('test:cart', JSON.stringify({ version: 1, items: [], couponCode: null }));

  const cart = new Cart({
    storage,
    storageKey: 'test:cart',
    initialState: {
      version: 1,
      items: [{ productId: 'mug', name: 'Taza', unitPriceCents: 895, quantity: 1, options: {} }],
      couponCode: null,
    },
  });

  assert.equal(cart.size, 1);
  assert.equal(cart.items[0].productId, 'mug');
});

test('persistencia: los errores de guardado no rompen el carrito', async () => {
  const failingStorage = {
    getItem: () => null,
    setItem: () => {
      throw new Error('disco lleno');
    },
    removeItem: () => {},
  };

  const cart = new Cart({ storage: failingStorage });
  const errors = [];
  cart.on(CartEvents.PERSISTENCE_ERROR, ({ error, key }) => errors.push([error.message, key]));

  cart.add(tee, 1); // no lanza
  await cart.flush(); // la cadena de guardado no se rechaza

  assert.deepEqual(errors, [['disco lleno', 'shopping-cart']]);
  assert.equal(cart.size, 1);
});

test('persistencia: autoSave desactivado no escribe en el storage', async () => {
  const storage = new InMemoryStorageAdapter();
  const cart = new Cart({ storage, autoSave: false });
  cart.add(tee, 1);
  await cart.flush();
  assert.equal(storage.getItem('shopping-cart'), null);
});

test('descuento con redondeo correcto', () => {
  const engine = new PricingEngine();
  // 1999 * 15 / 100 = 299.85 -> 300
  const totals = engine.compute(
    [{ key: 'tee', productId: 'tee', name: 'Camiseta', unitPriceCents: 1999, quantity: 1, options: {} }],
    { discount: percentageDiscount(15) }
  );
  assert.equal(totals.discountCents, 300);
  assert.equal(totals.totalCents, 1699);
});

test('estrategias personalizadas reciben el contexto completo', () => {
  const calls = [];
  const engine = new PricingEngine({
    tax: (ctx) => {
      calls.push(ctx);
      return 100;
    },
    shipping: (ctx) => (ctx.netSubtotalCents > 1000 ? 0 : 300),
  });

  const totals = engine.compute([
    { key: 'a', productId: 'a', name: 'A', unitPriceCents: 900, quantity: 2, options: {} },
  ], { discount: () => 100 });

  assert.equal(totals.subtotalCents, 1800);
  assert.equal(totals.discountCents, 100);
  assert.equal(totals.netSubtotalCents, 1700);
  assert.equal(totals.shippingCents, 0);
  assert.equal(totals.taxCents, 100);
  assert.equal(totals.totalCents, 1800);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].shippingCents, 0);
  assert.equal(calls[0].lines[0].lineTotalCents, 1800);
});

test('estrategias inválidas se sanean a 0 céntimos', () => {
  const engine = new PricingEngine({
    tax: () => Number.NaN,
    shipping: () => -50,
  });
  const totals = engine.compute([
    { key: 'a', productId: 'a', name: 'A', unitPriceCents: 500, quantity: 1, options: {} },
  ], { discount: () => 99999 });

  assert.equal(totals.discountCents, 500); // recortado al subtotal
  assert.equal(totals.shippingCents, 0);
  assert.equal(totals.taxCents, 0);
  assert.equal(totals.totalCents, 0);
});

test('un carrito vacío no paga envío', () => {
  const engine = new PricingEngine({ shipping: flatShipping(590) });
  const totals = engine.compute([]);
  assert.equal(totals.shippingCents, 0);
  assert.equal(totals.totalCents, 0);
});

test('validación de fábricas de estrategias', () => {
  assert.throws(() => percentageDiscount(150), ValidationError);
  assert.throws(() => percentageDiscount(-1), ValidationError);
  assert.throws(() => fixedDiscount(-5), ValidationError);
  assert.throws(() => flatShipping(-1), ValidationError);
  assert.throws(() => percentageTax(-3), ValidationError);
  assert.throws(() => new PricingEngine({ tax: 'no-funcion' }), TypeError);
  assert.throws(() => new PricingEngine({ shipping: null }), TypeError);
});

test('utilidades de dinero', () => {
  assert.equal(toCents('19.99'), 1999);
  assert.equal(toCents(0.1), 10);
  assert.throws(() => toCents('abc'), ValidationError);

  const formatted = formatCents(1999);
  assert.equal(typeof formatted, 'string');
  assert.ok(formatted.includes('€'), formatted);
  assert.throws(() => formatCents(19.99), ValidationError);
});
