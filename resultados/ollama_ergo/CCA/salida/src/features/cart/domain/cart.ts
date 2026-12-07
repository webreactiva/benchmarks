import type { Product } from '../../catalog/model/product';

export const FREE_SHIPPING_THRESHOLD_CENTS = 8000;
export const SHIPPING_COST_CENTS = 499;

export interface CartItem {
  productId: string;
  name: string;
  priceCents: number;
  quantity: number;
  stock: number;
  image: string;
}

export interface CartState {
  items: Record<string, CartItem>;
}

export type CartAction =
  | { type: 'cart/itemAdded'; product: Product; quantity?: number }
  | { type: 'cart/quantitySet'; productId: string; quantity: number }
  | { type: 'cart/itemRemoved'; productId: string }
  | { type: 'cart/cleared' }
  | { type: 'cart/hydrated'; state: CartState };

export interface CartSummary {
  itemCount: number;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  amountToFreeShippingCents: number;
  freeShippingProgress: number;
}

export const emptyCart: CartState = { items: {} };

function normalizeQuantity(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.floor(value));
}

function toCartItem(product: Product, quantity: number): CartItem {
  return {
    productId: product.id,
    name: product.name,
    priceCents: product.priceCents,
    quantity,
    stock: product.stock,
    image: product.image,
  };
}

export function reconcileCart(
  state: CartState,
  catalog: Product[],
): CartState {
  const productsById = new Map(catalog.map((product) => [product.id, product]));
  const nextItems: Record<string, CartItem> = {};
  let hasChanges = false;

  for (const item of Object.values(state.items)) {
    const product = productsById.get(item.productId);

    if (!product || product.stock < 1) {
      hasChanges = true;
      continue;
    }

    const quantity = Math.min(item.quantity, product.stock);
    const reconciledItem = toCartItem(product, quantity);

    if (
      quantity !== item.quantity ||
      reconciledItem.name !== item.name ||
      reconciledItem.priceCents !== item.priceCents ||
      reconciledItem.stock !== item.stock ||
      reconciledItem.image !== item.image
    ) {
      hasChanges = true;
    }

    nextItems[item.productId] = reconciledItem;
  }

  return hasChanges ? { items: nextItems } : state;
}

export function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'cart/itemAdded': {
      const requestedQuantity = normalizeQuantity(action.quantity ?? 1);

      if (requestedQuantity === 0 || action.product.stock < 1) {
        return state;
      }

      const currentQuantity = state.items[action.product.id]?.quantity ?? 0;
      const nextQuantity = Math.min(
        currentQuantity + requestedQuantity,
        action.product.stock,
      );

      if (nextQuantity === currentQuantity) {
        return state;
      }

      return {
        items: {
          ...state.items,
          [action.product.id]: toCartItem(action.product, nextQuantity),
        },
      };
    }

    case 'cart/quantitySet': {
      const item = state.items[action.productId];

      if (!item) {
        return state;
      }

      const requestedQuantity = normalizeQuantity(action.quantity);

      if (requestedQuantity === 0) {
        const nextItems = { ...state.items };
        delete nextItems[action.productId];
        return { items: nextItems };
      }

      const nextQuantity = Math.min(requestedQuantity, item.stock);

      if (nextQuantity === item.quantity) {
        return state;
      }

      return {
        items: {
          ...state.items,
          [action.productId]: { ...item, quantity: nextQuantity },
        },
      };
    }

    case 'cart/itemRemoved': {
      if (!state.items[action.productId]) {
        return state;
      }

      const nextItems = { ...state.items };
      delete nextItems[action.productId];
      return { items: nextItems };
    }

    case 'cart/cleared':
      return Object.keys(state.items).length === 0 ? state : emptyCart;

    case 'cart/hydrated':
      return action.state;

    default:
      return state;
  }
}

export function selectCartItems(state: CartState): CartItem[] {
  return Object.values(state.items);
}

export function selectCartSummary(state: CartState): CartSummary {
  const { itemCount, subtotalCents } = selectCartItems(state).reduce(
    (totals, item) => ({
      itemCount: totals.itemCount + item.quantity,
      subtotalCents: totals.subtotalCents + item.priceCents * item.quantity,
    }),
    { itemCount: 0, subtotalCents: 0 },
  );

  const shippingCents =
    subtotalCents === 0 || subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS
      ? 0
      : SHIPPING_COST_CENTS;

  return {
    itemCount,
    subtotalCents,
    shippingCents,
    totalCents: subtotalCents + shippingCents,
    amountToFreeShippingCents: Math.max(
      0,
      FREE_SHIPPING_THRESHOLD_CENTS - subtotalCents,
    ),
    freeShippingProgress: Math.min(
      100,
      (subtotalCents / FREE_SHIPPING_THRESHOLD_CENTS) * 100,
    ),
  };
}
