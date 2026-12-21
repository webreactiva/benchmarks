import pg from 'pg';
import { buildApp } from './app.ts';
import { databaseUrl, int, jwtSecret } from './config.ts';
import { createRedis } from './redis.ts';

const redis = createRedis();
const pool = new pg.Pool({
  connectionString: databaseUrl(),
  max: int('PG_POOL_MAX', 10),
  connectionTimeoutMillis: 2_000,
  statement_timeout: 5_000,
});
const app = buildApp({ redis, pool, jwtSecret: jwtSecret(), logger: true });

// Sin estos manejadores, un corte de conexión tumbaría el proceso.
redis.on('error', (err) => app.log.error({ err }, 'Error de Redis'));
pool.on('error', (err) => app.log.error({ err }, 'Error de Postgres'));

let closing = false;
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, async () => {
    if (closing) return;
    closing = true;
    await app.close(); // Espera a las peticiones en curso.
    await Promise.allSettled([redis.quit(), pool.end()]);
    process.exit(0);
  });
}

await app.listen({ port: int('PORT', 3000), host: process.env.HOST ?? '0.0.0.0' });
