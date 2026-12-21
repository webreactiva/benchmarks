// Lógica pura del carrito: sin E/S, fácil de probar y de razonar.
import { AppError } from './errors.js';

export const MAX_QUANTITY = 99;
export const MAX_LINES = 100;

export interface CartLine {
  productId: string;
  quantity: number;
}

export interface Cart {
  id: string;
  version: number;
  lines: CartLine[];
  /** Operaciones ya aplicadas. Viven dentro del carrito para escribirse atómicamente con él. */
  applied: { key: string; fingerprint: string }[];
  createdAt: string;
  updatedAt: string;
}

function checkQuantity(quantity: number): void {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    throw new AppError(422, 'INVALID_QUANTITY', `La cantidad por producto debe estar entre 1 y ${MAX_QUANTITY}`);
  }
}

export function addItem(lines: CartLine[], productId: string, quantity: number): CartLine[] {
  const current = lines.find((l) => l.productId === productId);
  if (current) return setQuantity(lines, productId, current.quantity + quantity);
  checkQuantity(quantity);
  if (lines.length >= MAX_LINES) {
    throw new AppError(422, 'CART_FULL', `El carrito admite como máximo ${MAX_LINES} productos distintos`);
  }
  return [...lines, { productId, quantity }];
}

export function setQuantity(lines: CartLine[], productId: string, quantity: number): CartLine[] {
  checkQuantity(quantity);
  requireLine(lines, productId);
  return lines.map((l) => (l.productId === productId ? { productId, quantity } : l));
}

export function removeItem(lines: CartLine[], productId: string): CartLine[] {
  requireLine(lines, productId);
  return lines.filter((l) => l.productId !== productId);
}

function requireLine(lines: CartLine[], productId: string): void {
  if (!lines.some((l) => l.productId === productId)) {
    throw new AppError(404, 'ITEM_NOT_FOUND', 'El producto no está en el carrito');
  }
}
