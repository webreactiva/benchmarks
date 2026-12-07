import { CartItem } from '../../domain/product';

export interface ICartStorage {
  saveCart(cartItems: CartItem[]): Promise<void>;
  loadCart(): Promise<CartItem[]>;
  clear(): Promise<void>;
}
