import { randomUUID } from 'node:crypto';
import type { Limits } from './config.ts';
import { ApiError } from './errors.ts';
import type { RedisClient } from './redis.ts';

/**
 * Un carrito es un hash de Redis: { rev, sealed?, "i:<sku>": cantidad }.
 *
 * - `rev` es un UUID nuevo en cada cambio; identifica un estado concreto.
 * - Cada operación es un script Lua, es decir, atómica y de un solo viaje.
 * - Todas las claves de un script comparten hash tag ({...}), por lo que
 *   funcionan en Redis Cluster y los carritos se reparten entre nodos.
 */
export type Owner = { type: 'guest' | 'user'; id: string };
export type Line = { sku: string; quantity: number };
export type Cart = { revision: string | null; lines: Line[] };

const CHANGE = `
if redis.call('HEXISTS', KEYS[1], 'sealed') == 1 then return {'SEALED'} end
local op, field, qty = ARGV[1], 'i:' .. ARGV[2], tonumber(ARGV[3])
local current = tonumber(redis.call('HGET', KEYS[1], field) or '0')
if op == 'remove' then
  if current == 0 then return {'OK', redis.call('HGETALL', KEYS[1])} end
  redis.call('HDEL', KEYS[1], field)
  -- Solo queda 'rev': el carrito está vacío.
  if redis.call('HLEN', KEYS[1]) <= 1 then redis.call('DEL', KEYS[1]) return {'OK', {}} end
else
  if op == 'add' then qty = current + qty end
  if qty > tonumber(ARGV[6]) then return {'MAX_QUANTITY'} end
  if current == 0 and redis.call('HLEN', KEYS[1]) - 1 >= tonumber(ARGV[7]) then return {'MAX_LINES'} end
  redis.call('HSET', KEYS[1], field, qty)
end
redis.call('HSET', KEYS[1], 'rev', ARGV[4])
redis.call('EXPIRE', KEYS[1], ARGV[5])
return {'OK', redis.call('HGETALL', KEYS[1])}
`;

const CLEAR = `
if redis.call('HEXISTS', KEYS[1], 'sealed') == 1 then return 0 end
redis.call('DEL', KEYS[1])
return 1
`;

// Bloquea el carrito de invitado para que nadie lo modifique mientras se fusiona.
const SEAL = `
if redis.call('EXISTS', KEYS[1]) == 0 then return {'OK', {}} end
local sealed = redis.call('HGET', KEYS[1], 'sealed')
if sealed and sealed ~= ARGV[1] then return {'SEALED'} end
redis.call('HSET', KEYS[1], 'sealed', ARGV[1])
return {'OK', redis.call('HGETALL', KEYS[1])}
`;

// KEYS[2] es una marca que hace que repetir la fusión no sume dos veces.
const ABSORB = `
local dropped = {}
if redis.call('EXISTS', KEYS[2]) == 0 then
  local maxQty, maxLines = tonumber(ARGV[4]), tonumber(ARGV[5])
  redis.call('HSET', KEYS[1], 'rev', ARGV[1])
  for n = 6, #ARGV, 2 do
    local field = 'i:' .. ARGV[n]
    local current = tonumber(redis.call('HGET', KEYS[1], field) or '0')
    if current == 0 and redis.call('HLEN', KEYS[1]) - 1 >= maxLines then
      dropped[#dropped + 1] = ARGV[n]
    else
      redis.call('HSET', KEYS[1], field, math.min(current + tonumber(ARGV[n + 1]), maxQty))
    end
  end
  redis.call('EXPIRE', KEYS[1], ARGV[2])
  redis.call('SET', KEYS[2], '1', 'EX', ARGV[3])
end
return {'OK', redis.call('HGETALL', KEYS[1]), dropped}
`;

// Resta lo comprado en vez de borrar: lo añadido durante el checkout se conserva.
const SETTLE = `
if redis.call('SET', KEYS[2], '1', 'NX', 'EX', ARGV[2]) == false then return 0 end
if redis.call('EXISTS', KEYS[1]) == 0 then return 1 end
for n = 3, #ARGV, 2 do
  local field = 'i:' .. ARGV[n]
  local current = tonumber(redis.call('HGET', KEYS[1], field) or '0')
  local left = current - tonumber(ARGV[n + 1])
  if left > 0 then redis.call('HSET', KEYS[1], field, left)
  elseif current > 0 then redis.call('HDEL', KEYS[1], field) end
end
redis.call('HSET', KEYS[1], 'rev', ARGV[1])
if redis.call('HLEN', KEYS[1]) <= 1 then redis.call('DEL', KEYS[1]) end
return 1
`;

type Reply = [status: string, hash?: string[], extra?: string[]];
type Script = (...args: (string | number)[]) => Promise<unknown>;
type Scripts = Record<'cartChange' | 'cartClear' | 'cartSeal' | 'cartAbsorb' | 'cartSettle', Script>;

const SETTLE_MARK_SECONDS = 2 * 24 * 60 * 60;

export function cartKey(owner: Owner): string {
  return `cart:{${owner.type}:${encodeURIComponent(owner.id)}}`;
}

export class CartStore {
  readonly #redis: RedisClient;
  readonly #scripts: Scripts;
  readonly #limits: Limits;

  constructor(redis: RedisClient, limits: Limits) {
    redis.defineCommand('cartChange', { numberOfKeys: 1, lua: CHANGE });
    redis.defineCommand('cartClear', { numberOfKeys: 1, lua: CLEAR });
    redis.defineCommand('cartSeal', { numberOfKeys: 1, lua: SEAL });
    redis.defineCommand('cartAbsorb', { numberOfKeys: 2, lua: ABSORB });
    redis.defineCommand('cartSettle', { numberOfKeys: 2, lua: SETTLE });
    this.#redis = redis;
    this.#scripts = redis as unknown as Scripts;
    this.#limits = limits;
  }

  async get(owner: Owner): Promise<Cart> {
    return fromHash(await this.#redis.hgetall(cartKey(owner)));
  }

  /** Suma unidades. No es idempotente: para reintentar sin riesgo, usar `set`. */
  add(owner: Owner, sku: string, quantity: number): Promise<Cart> {
    return this.#change(owner, 'add', sku, quantity);
  }

  set(owner: Owner, sku: string, quantity: number): Promise<Cart> {
    return this.#change(owner, 'set', sku, quantity);
  }

  remove(owner: Owner, sku: string): Promise<Cart> {
    return this.#change(owner, 'remove', sku, 0);
  }

  async clear(owner: Owner): Promise<void> {
    if ((await this.#scripts.cartClear(cartKey(owner))) === 0) throw sealedError();
  }

  /**
   * Pasa el carrito de invitado al del usuario. Viven en slots distintos, así que
   * no puede ser una sola operación atómica: son tres pasos repetibles
   * (bloquear, absorber una única vez, borrar). Si el proceso muere a medias,
   * repetir la llamada termina el trabajo sin perder ni duplicar nada.
   */
  async merge(guestId: string, user: Owner): Promise<{ cart: Cart; dropped: string[] }> {
    const guestKey = cartKey({ type: 'guest', id: guestId });
    const userKey = cartKey(user);
    const guest = parse((await this.#scripts.cartSeal(guestKey, userKey)) as Reply);
    if (guest.lines.length === 0) return { cart: await this.get(user), dropped: [] };

    const reply = (await this.#scripts.cartAbsorb(
      userKey,
      // Por revisión y no por id: el mismo id puede volver a usarse tras cerrar sesión.
      `${userKey}:merged:${guest.revision}`,
      randomUUID(),
      this.#limits.userTtlSeconds,
      // La marca se crea después que el carrito de invitado, luego caduca después.
      this.#limits.guestTtlSeconds,
      this.#limits.maxQuantity,
      this.#limits.maxLines,
      ...pairs(guest.lines),
    )) as Reply;
    await this.#redis.del(guestKey);
    return { cart: parse(reply), dropped: reply[2] ?? [] };
  }

  /** Retira del carrito lo que ya se ha comprado, una sola vez por pedido. */
  async settle(owner: Owner, orderId: string, lines: Line[]): Promise<void> {
    const key = cartKey(owner);
    await this.#scripts.cartSettle(
      key, `${key}:settled:${orderId}`, randomUUID(), SETTLE_MARK_SECONDS, ...pairs(lines),
    );
  }

  async #change(owner: Owner, op: string, sku: string, quantity: number): Promise<Cart> {
    const ttl = owner.type === 'user' ? this.#limits.userTtlSeconds : this.#limits.guestTtlSeconds;
    const reply = (await this.#scripts.cartChange(
      cartKey(owner), op, sku, quantity, randomUUID(), ttl,
      this.#limits.maxQuantity, this.#limits.maxLines,
    )) as Reply;
    if (reply[0] === 'MAX_QUANTITY') {
      throw new ApiError(422, 'max_quantity', `Máximo ${this.#limits.maxQuantity} unidades por producto`);
    }
    if (reply[0] === 'MAX_LINES') {
      throw new ApiError(422, 'max_lines', `Máximo ${this.#limits.maxLines} productos distintos por carrito`);
    }
    return parse(reply);
  }
}

function sealedError(): ApiError {
  return new ApiError(409, 'cart_merged', 'Este carrito de invitado ya se está fusionando con una cuenta');
}

function parse(reply: Reply): Cart {
  if (reply[0] === 'SEALED') throw sealedError();
  const flat = reply[1] ?? [];
  const hash: Record<string, string> = {};
  for (let n = 0; n < flat.length; n += 2) hash[flat[n]!] = flat[n + 1]!;
  return fromHash(hash);
}

function fromHash(hash: Record<string, string>): Cart {
  const lines = Object.entries(hash)
    .filter(([field]) => field.startsWith('i:'))
    .map(([field, quantity]) => ({ sku: field.slice(2), quantity: Number(quantity) }))
    // Redis no garantiza el orden de los campos de un hash.
    .sort((a, b) => (a.sku < b.sku ? -1 : 1));
  return { revision: hash.rev ?? null, lines };
}

function pairs(lines: Line[]): (string | number)[] {
  return lines.flatMap(({ sku, quantity }) => [sku, quantity]);
}
