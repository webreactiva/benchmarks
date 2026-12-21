import { Redis } from 'ioredis';
import { buildApp } from './app.js';
import { StaticCatalog } from './catalog.js';
import { MemoryCartRepository } from './repository/memory.js';
import { RedisCartRepository } from './repository/redis.js';
import { CartService } from './service.js';

const { PORT = '3000', HOST = '0.0.0.0', REDIS_URL, CART_TTL_SECONDS = '604800', LOG_LEVEL = 'info', NODE_ENV } = process.env;

const ttl = Number(CART_TTL_SECONDS);
if (!Number.isInteger(ttl) || ttl <= 0) throw new Error('CART_TTL_SECONDS debe ser un entero positivo');
// En producción, arrancar en memoria perdería carritos y rompería las réplicas sin avisar.
if (!REDIS_URL && NODE_ENV === 'production') throw new Error('REDIS_URL es obligatoria en producción');

const redis = REDIS_URL ? new Redis(REDIS_URL, { maxRetriesPerRequest: 1, commandTimeout: 1000 }) : null;
const repository = redis ? new RedisCartRepository(redis, ttl) : new MemoryCartRepository();
const app = buildApp(new CartService(repository, new StaticCatalog()), repository, { logger: { level: LOG_LEVEL } });

redis?.on('error', (error) => app.log.error({ error: error.message }, 'redis'));
if (!redis) app.log.warn('Sin REDIS_URL: los carritos se guardan en memoria (solo desarrollo)');

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    await app.close(); // deja terminar las peticiones en curso
    redis?.disconnect();
  });
}

await app.listen({ port: Number(PORT), host: HOST });
