import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from 'react';
import type { Product } from '../../catalog/model/product';
import {
  cartReducer,
  reconcileCart,
  selectCartItems,
  selectCartSummary,
  type CartItem,
  type CartState,
  type CartSummary,
} from '../domain/cart';
import {
  CART_STORAGE_KEY,
  loadCart,
  saveCart,
} from '../infrastructure/cartStorage';

interface CartContextValue {
  state: CartState;
  items: CartItem[];
  summary: CartSummary;
  addItem: (product: Product, quantity?: number) => void;
  setQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

interface CartProviderProps {
  children: ReactNode;
  catalog: Product[];
}

export function CartProvider({ children, catalog }: CartProviderProps) {
  const [state, dispatch] = useReducer(cartReducer, catalog, (products) =>
    reconcileCart(loadCart(), products),
  );

  useEffect(() => {
    saveCart(state);
  }, [state]);

  useEffect(() => {
    function synchronizeCart(event: StorageEvent) {
      if (event.key !== CART_STORAGE_KEY && event.key !== null) {
        return;
      }

      dispatch({
        type: 'cart/hydrated',
        state: reconcileCart(loadCart(), catalog),
      });
    }

    window.addEventListener('storage', synchronizeCart);
    return () => window.removeEventListener('storage', synchronizeCart);
  }, [catalog]);

  const addItem = useCallback((product: Product, quantity = 1) => {
    dispatch({ type: 'cart/itemAdded', product, quantity });
  }, []);

  const setQuantity = useCallback((productId: string, quantity: number) => {
    dispatch({ type: 'cart/quantitySet', productId, quantity });
  }, []);

  const removeItem = useCallback((productId: string) => {
    dispatch({ type: 'cart/itemRemoved', productId });
  }, []);

  const clearCart = useCallback(() => {
    dispatch({ type: 'cart/cleared' });
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      state,
      items: selectCartItems(state),
      summary: selectCartSummary(state),
      addItem,
      setQuantity,
      removeItem,
      clearCart,
    }),
    [state, addItem, setQuantity, removeItem, clearCart],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error('useCart must be used inside CartProvider');
  }

  return context;
}
