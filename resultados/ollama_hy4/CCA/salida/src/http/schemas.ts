import { z } from 'zod';

export const skuSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9._:-]+$/, 'SKU con caracteres no permitidos');

export const quantitySchema = z.coerce.number().int().min(1).max(999);
export const setQuantitySchema = z.coerce.number().int().min(0).max(999);
export const currencySchema = z.enum(['EUR', 'USD', 'GBP']);
export const cartIdSchema = z.string().min(1).max(128);
export const idempotencyKeySchema = z.string().min(8).max(128);

export const createCartBody = z.object({ currency: currencySchema.optional() }).strict();
export const addItemBody = z.object({ sku: skuSchema, quantity: quantitySchema }).strict();
export const setQuantityBody = z.object({ quantity: setQuantitySchema }).strict();
export const couponBody = z.object({ code: z.string().min(1).max(40) }).strict();
export const mergeBody = z
  .object({ guestCartId: cartIdSchema, guestToken: z.string().min(1).max(512) })
  .strict();
export const cartParams = z.object({ cartId: cartIdSchema });
export const itemParams = z.object({ cartId: cartIdSchema, sku: skuSchema });
export const devTokenBody = z.object({ userId: z.string().min(1).max(128) }).strict();

export type CreateCartBody = z.infer<typeof createCartBody>;
export type AddItemBody = z.infer<typeof addItemBody>;
export type SetQuantityBody = z.infer<typeof setQuantityBody>;
export type CouponBody = z.infer<typeof couponBody>;
export type MergeBody = z.infer<typeof mergeBody>;

/** Lanza ZodError (el manejador global lo traduce a 400 con detalles). */
export function parse<T extends z.ZodTypeAny>(schema: T, value: unknown): z.infer<T> {
  return schema.parse(value);
}
