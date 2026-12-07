import { describe, expect, it } from 'vitest';
import type { Product } from '../../catalog/model/product';
import {
  cartReducer,
  emptyCart,
  FREE_SHIPPING_THRESHOLD_CENTS,
  reconcileCart,
  selectCartSummary,
  SHIPPING_COST_CENTS,
  type CartState,
} from './cart';

const headphones: Product = {
  id: 'headphones',
  name: 'Aurora Headphones',
  category: 'Audio',
  description: 'Wireless headphones',
  priceCents: 5900,
  stock: 3,
  image: '/headphones.jpg',
};

const keyboard: Product = {
  ...headphones,
  id: 'keyboard',
  name: 'Type Mechanical',
  priceCents: 2100,
  stock: 5,
};

function stateWith(...products: Product[]): CartState {
  return products.reduce(
    (state, product) =>
      cartReducer(state, { type: 'cart/itemAdded', product }),
    emptyCart,
  );
}

describe('cartReducer', () => {
  it('adds a product with quantity one', () => {
    const state = cartReducer(emptyCart, {
      type: 'cart/itemAdded',
      product: headphones,
    });

    expect(state.items.headphones).toMatchObject({
      productId: 'headphones',
      priceCents: 5900,
      quantity: 1,
    });
  });

  it('accumulates quantities without mutating the previous state', () => {
    const initialState = stateWith(headphones);
    const nextState = cartReducer(initialState, {
      type: 'cart/itemAdded',
      product: headphones,
      quantity: 2,
    });

    expect(initialState.items.headphones.quantity).toBe(1);
    expect(nextState.items.headphones.quantity).toBe(3);
  });

  it('never exceeds the available stock', () => {
    const state = cartReducer(emptyCart, {
      type: 'cart/itemAdded',
      product: headphones,
      quantity: 99,
    });

    expect(state.items.headphones.quantity).toBe(headphones.stock);
  });

  it('ignores invalid additions and products without stock', () => {
    const zeroQuantity = cartReducer(emptyCart, {
      type: 'cart/itemAdded',
      product: headphones,
      quantity: 0,
    });
    const outOfStock = cartReducer(emptyCart, {
      type: 'cart/itemAdded',
      product: { ...headphones, stock: 0 },
    });

    expect(zeroQuantity).toBe(emptyCart);
    expect(outOfStock).toBe(emptyCart);
  });

  it('updates quantities and clamps them to the available stock', () => {
    const initialState = stateWith(headphones);
    const increased = cartReducer(initialState, {
      type: 'cart/quantitySet',
      productId: headphones.id,
      quantity: 2,
    });
    const clamped = cartReducer(increased, {
      type: 'cart/quantitySet',
      productId: headphones.id,
      quantity: 20,
    });

    expect(increased.items.headphones.quantity).toBe(2);
    expect(clamped.items.headphones.quantity).toBe(headphones.stock);
  });

  it('removes a line when its quantity becomes zero', () => {
    const state = cartReducer(stateWith(headphones), {
      type: 'cart/quantitySet',
      productId: headphones.id,
      quantity: 0,
    });

    expect(state.items.headphones).toBeUndefined();
  });

  it('removes individual lines and clears the complete cart', () => {
    const initialState = stateWith(headphones, keyboard);
    const withoutHeadphones = cartReducer(initialState, {
      type: 'cart/itemRemoved',
      productId: headphones.id,
    });
    const cleared = cartReducer(withoutHeadphones, { type: 'cart/cleared' });

    expect(withoutHeadphones.items.headphones).toBeUndefined();
    expect(withoutHeadphones.items.keyboard).toBeDefined();
    expect(cleared.items).toEqual({});
  });
});

describe('reconcileCart', () => {
  it('refreshes price, stock and product data from the current catalog', () => {
    const persistedState: CartState = {
      items: {
        headphones: {
          productId: 'headphones',
          name: 'Old name',
          priceCents: 9999,
          quantity: 3,
          stock: 3,
          image: '/old.jpg',
        },
      },
    };

    const reconciled = reconcileCart(persistedState, [
      { ...headphones, stock: 2, priceCents: 4900 },
    ]);

    expect(reconciled.items.headphones).toMatchObject({
      name: headphones.name,
      priceCents: 4900,
      quantity: 2,
      stock: 2,
      image: headphones.image,
    });
  });

  it('drops products that no longer exist or have no stock', () => {
    const state = stateWith(headphones, keyboard);
    const reconciled = reconcileCart(state, [
      { ...headphones, stock: 0 },
    ]);

    expect(reconciled.items).toEqual({});
  });

  it('keeps the same state reference when nothing changed', () => {
    const state = stateWith(headphones);

    expect(reconcileCart(state, [headphones])).toBe(state);
  });
});

describe('selectCartSummary', () => {
  it('returns zeroes for an empty cart', () => {
    expect(selectCartSummary(emptyCart)).toEqual({
      itemCount: 0,
      subtotalCents: 0,
      shippingCents: 0,
      totalCents: 0,
      amountToFreeShippingCents: FREE_SHIPPING_THRESHOLD_CENTS,
      freeShippingProgress: 0,
    });
  });

  it('calculates item count, subtotal, shipping and total in cents', () => {
    const summary = selectCartSummary(stateWith(headphones));

    expect(summary).toMatchObject({
      itemCount: 1,
      subtotalCents: 5900,
      shippingCents: SHIPPING_COST_CENTS,
      totalCents: 5900 + SHIPPING_COST_CENTS,
      amountToFreeShippingCents: 2100,
      freeShippingProgress: 73.75,
    });
  });

  it('offers free shipping at the configured threshold', () => {
    const state = cartReducer(emptyCart, {
      type: 'cart/itemAdded',
      product: { ...headphones, priceCents: FREE_SHIPPING_THRESHOLD_CENTS },
    });
    const summary = selectCartSummary(state);

    expect(summary.shippingCents).toBe(0);
    expect(summary.totalCents).toBe(FREE_SHIPPING_THRESHOLD_CENTS);
    expect(summary.amountToFreeShippingCents).toBe(0);
    expect(summary.freeShippingProgress).toBe(100);
  });
});
