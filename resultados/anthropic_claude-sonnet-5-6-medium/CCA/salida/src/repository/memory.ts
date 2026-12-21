// Para desarrollo y pruebas. No comparte estado entre réplicas y no caduca carritos.
import type { Cart } from '../domain.js';
import type { CartRepository, SaveResult } from './types.js';

export class MemoryCartRepository implements CartRepository {
  private readonly carts = new Map<string, Cart>();

  async create(cart: Cart) {
    this.carts.set(cart.id, structuredClone(cart));
  }

  async get(id: string) {
    const cart = this.carts.get(id);
    return cart ? structuredClone(cart) : null;
  }

  async save(cart: Cart, expectedVersion: number): Promise<SaveResult> {
    const current = this.carts.get(cart.id);
    if (!current) return 'not_found';
    if (current.version !== expectedVersion) return 'conflict';
    this.carts.set(cart.id, structuredClone(cart));
    return 'saved';
  }

  async delete(id: string) {
    return this.carts.delete(id);
  }

  async ping() {}
}
