import { emptyCart, type CartItem, type CartState } from '../domain/cart';

export const CART_STORAGE_KEY = 'nexo.cart';

interface PersistedCartV1 {
  version: 1;
  items: CartItem[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseCartItem(value: unknown): CartItem | null {
  if (!isRecord(value)) {
    return null;
  }

  const { productId, name, priceCents, quantity, stock, image } = value;

  if (
    typeof productId !== 'string' ||
    productId.length === 0 ||
    typeof name !== 'string' ||
    typeof image !== 'string' ||
    !Number.isInteger(priceCents) ||
    (priceCents as number) < 0 ||
    !Number.isInteger(stock) ||
    (stock as number) < 1 ||
    !Number.isInteger(quantity) ||
    (quantity as number) < 1 ||
    (quantity as number) > (stock as number)
  ) {
    return null;
  }

  return {
    productId,
    name,
    priceCents: priceCents as number,
    quantity: quantity as number,
    stock: stock as number,
    image,
  };
}

export function loadCart(): CartState {
  if (typeof window === 'undefined') {
    return emptyCart;
  }

  try {
    const rawCart = window.localStorage.getItem(CART_STORAGE_KEY);

    if (!rawCart) {
      return emptyCart;
    }

    const persistedCart: unknown = JSON.parse(rawCart);

    if (
      !isRecord(persistedCart) ||
      persistedCart.version !== 1 ||
      !Array.isArray(persistedCart.items)
    ) {
      return emptyCart;
    }

    const items = persistedCart.items
      .map(parseCartItem)
      .filter((item): item is CartItem => item !== null);

    return {
      items: Object.fromEntries(items.map((item) => [item.productId, item])),
    };
  } catch {
    return emptyCart;
  }
}

export function saveCart(state: CartState): void {
  if (typeof window === 'undefined') {
    return;
  }

  const persistedCart: PersistedCartV1 = {
    version: 1,
    items: Object.values(state.items),
  };

  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(persistedCart));
  } catch {
    // The cart remains usable when storage is full or blocked by the browser.
  }
}