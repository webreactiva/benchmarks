import { ICartStorage } from './storage-interface';
import { CartItem } from '../../domain/product';

export class MemoryCartStorage implements ICartStorage {
  private storage: CartItem[] = [];

  async saveCart(cartItems: CartItem[]): Promise<void> {
    this.storage = [...cartItems];
    console.log('[Storage] Cart saved in memory.');
  }

  async loadCart(): Promise<CartItem[]> {
    return [...this.storage];
  }

  async clear(): Promise<void> {
    this.storage = [];
    console.log('[Storage] Memory storage cleared.');
  }
}
