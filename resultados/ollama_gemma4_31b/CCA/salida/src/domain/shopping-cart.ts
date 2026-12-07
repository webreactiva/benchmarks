import { Product, CartItem } from './product';
import { Cart } from './cart';

export class ShoppingCart implements Cart {
  private items: Map<string, CartItem> = new Map();

  addItem(product: Product, quantity: number): void {
    const existingItem = this.items.get(product.id);
    if (existingItem) {
      this.updateQuantity(product.id, existingItem.quantity + quantity);
    } else {
      this.items.set(product.id, { product, quantity });
    }
  }

  removeItem(productId: string): void {
    this.items.delete(productId);
  }

  updateQuantity(productId: string, quantity: number): void {
    const item = this.items.get(productId);
    if (item) {
      if (quantity <= 0) {
        this.removeItem(productId);
      } else {
        this.items.set(productId, { ...item, quantity });
      }
    }
  }

  getTotalPrice(): number {
    return Array.from(this.items.values()).reduce(
      (total, item) => total + item.product.price * item.quantity,
      0
    );
  }

  getItems(): CartItem[] {
    return Array.from(this.items.values());
  }

  clear(): void {
    this.items.clear();
  }
}
