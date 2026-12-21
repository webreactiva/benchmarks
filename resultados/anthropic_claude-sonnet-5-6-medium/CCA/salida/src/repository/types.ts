import type { Cart } from '../domain.js';

export type SaveResult = 'saved' | 'conflict' | 'not_found';

export interface CartRepository {
  create(cart: Cart): Promise<void>;
  /** Leer un carrito renueva su caducidad. */
  get(id: string): Promise<Cart | null>;
  /** Compare-and-set: solo guarda si la versión almacenada es `expectedVersion`. */
  save(cart: Cart, expectedVersion: number): Promise<SaveResult>;
  delete(id: string): Promise<boolean>;
  ping(): Promise<void>;
}
