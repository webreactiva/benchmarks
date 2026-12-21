import type { Redis } from 'ioredis';
import type { Cart } from '../domain.js';
import { AppError } from '../errors.js';
import type { CartRepository, SaveResult } from './types.js';

// Redis ejecuta el script de forma atómica: nadie puede escribir entre el GET y el SET.
const COMPARE_AND_SET = `
local current = redis.call('GET', KEYS[1])
if not current then return -1 end
if cjson.decode(current).version ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
return 1
`;

/** Una clave por carrito, así que ninguna operación cruza claves. */
export class RedisCartRepository implements CartRepository {
  constructor(
    private readonly redis: Redis,
    private readonly ttlSeconds: number,
  ) {}

  async create(cart: Cart) {
    await this.run(() => this.redis.set(key(cart.id), JSON.stringify(cart), 'EX', this.ttlSeconds));
  }

  async get(id: string) {
    const raw = await this.run(() => this.redis.getex(key(id), 'EX', this.ttlSeconds));
    return raw ? (JSON.parse(raw) as Cart) : null;
  }

  async save(cart: Cart, expectedVersion: number): Promise<SaveResult> {
    const result = await this.run(() =>
      this.redis.eval(COMPARE_AND_SET, 1, key(cart.id), expectedVersion, JSON.stringify(cart), this.ttlSeconds),
    );
    return result === 1 ? 'saved' : result === 0 ? 'conflict' : 'not_found';
  }

  async delete(id: string) {
    return (await this.run(() => this.redis.del(key(id)))) === 1;
  }

  async ping() {
    await this.run(() => this.redis.ping());
  }

  private async run<T>(command: () => Promise<T>): Promise<T> {
    try {
      return await command();
    } catch (cause) {
      const error = new AppError(503, 'STORAGE_UNAVAILABLE', 'Almacenamiento no disponible, reintente');
      error.cause = cause;
      throw error;
    }
  }
}

const key = (id: string) => `cart:${id}`;
