import { Product, CartItem } from './product';

export interface Cart {
  addItem(product: Product, quantity: number): void;
  removeItem(productId: string): void;
  updateQuantity(productId: string, quantity: number): void;
  getTotalPrice(): number;
  getItems(): CartItem[];
  clear(): void;
}
