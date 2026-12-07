import type { Currency } from './money.js';

export type CartId = string;
export type Sku = string;
export type UserId = string;
export type CouponCode = string;
export type EventId = string;

/**
 * El carrito pertenece a un usuario autenticado o a un portador anónimo.
 * El dueño se guarda dentro del estado: así cualquier réplica puede servir
 * cualquier carrito sin afinidad de sesión (sin sticky sessions).
 */
export type CartOwner =
  | { readonly kind: 'guest'; readonly guestId: string }
  | { readonly kind: 'user'; readonly userId: UserId };

export interface CartLine {
  readonly sku: Sku;
  readonly quantity: number;
  readonly addedAt: number;
  readonly updatedAt: number;
  /**
   * Precio unitario en el momento de añadir la línea. Es INFORMATIVO: permite
   * avisar de cambios de precio. El total siempre se calcula con el precio
   * actual del catálogo, resuelto en servidor (nunca se confía en el cliente).
   */
  readonly unitPriceSnapshotMinor: number | null;
}

export interface Cart {
  readonly id: CartId;
  readonly owner: CartOwner;
  readonly currency: Currency;
  readonly lines: Readonly<Record<Sku, CartLine>>;
  readonly couponCode: string | null;
  /** Versión para control de concurrencia optimista (CAS). */
  readonly version: number;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly expiresAt: number;
  /** Hash SHA-256 del token del carrito anónimo. Nunca se expone en la API. */
  readonly guestSecretHash: string | null;
}

export interface Product {
  readonly sku: Sku;
  readonly name: string;
  readonly unitPriceMinor: number;
  readonly currency: Currency;
  readonly available: boolean;
  readonly maxQuantityPerCart: number;
  readonly taxRateBps: number;
}

export type CouponKind = 'percentage' | 'fixed';

export interface Coupon {
  readonly code: CouponCode;
  readonly kind: CouponKind;
  /** `percentage` -> puntos básicos; `fixed` -> unidades menores. */
  readonly value: number;
  readonly minSubtotalMinor: number;
  readonly currency: Currency;
  readonly active: boolean;
}

export interface PricedLine {
  readonly sku: Sku;
  readonly name: string;
  readonly quantity: number;
  readonly unitPriceMinor: number;
  readonly unitPriceSnapshotMinor: number | null;
  readonly lineSubtotalMinor: number;
  readonly priceChanged: boolean;
  readonly available: boolean;
  readonly maxQuantityPerCart: number;
  readonly issue: 'unavailable' | 'over_limit' | null;
}

export interface CartTotals {
  readonly subtotalMinor: number;
  readonly discountMinor: number;
  readonly taxMinor: number;
  readonly shippingMinor: number;
  readonly grandTotalMinor: number;
  readonly currency: Currency;
}

/** Vista enriquecida que se devuelve a los clientes. */
export interface CartView {
  readonly id: CartId;
  readonly ownerKind: 'guest' | 'user';
  readonly currency: Currency;
  readonly items: readonly PricedLine[];
  readonly totals: CartTotals;
  readonly couponCode: string | null;
  readonly version: number;
  readonly updatedAt: number;
  readonly expiresAt: number;
  readonly warnings: readonly string[];
}

export type CartEventType =
  | 'cart.created'
  | 'cart.item_added'
  | 'cart.item_updated'
  | 'cart.item_removed'
  | 'cart.cleared'
  | 'cart.coupon_applied'
  | 'cart.coupon_removed'
  | 'cart.merged'
  | 'cart.checkout_started';

/**
 * Evento de dominio con identificador propio para que los consumidores
 * aguas abajo (analítica, inventario, CRM) puedan deduplicar de forma idempotente.
 */
export interface CartEvent {
  readonly eventId: EventId;
  readonly type: CartEventType;
  readonly occurredAt: number;
  readonly cartId: CartId;
  readonly userId: UserId | null;
  readonly version: number;
  readonly payload: Readonly<Record<string, unknown>>;
}
