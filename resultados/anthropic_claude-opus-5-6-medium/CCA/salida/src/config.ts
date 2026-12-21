function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
}

export function int(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${name} debe ser un entero positivo`);
  return value;
}

const DAY = 24 * 60 * 60;

export const limits = {
  maxQuantity: 99,
  maxLines: 100,
  guestTtlSeconds: 7 * DAY,
  userTtlSeconds: 90 * DAY,
};
export type Limits = typeof limits;

export function databaseUrl(): string {
  return required('DATABASE_URL');
}

export function jwtSecret(): Uint8Array {
  const secret = required('JWT_SECRET');
  if (secret.length < 32) throw new Error('JWT_SECRET debe tener al menos 32 caracteres');
  return new TextEncoder().encode(secret);
}
