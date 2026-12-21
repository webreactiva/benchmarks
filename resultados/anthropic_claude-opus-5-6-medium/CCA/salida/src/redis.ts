import { Cluster, Redis } from 'ioredis';

export type RedisClient = Redis | Cluster;

export function createRedis(): RedisClient {
  const options = {
    maxRetriesPerRequest: 1,
    connectTimeout: 2_000,
    commandTimeout: 2_000,
    // Si la conexión cae a mitad de un "añadir", no sabemos si llegó a ejecutarse.
    // Reenviarlo a ciegas podría sumar dos veces; preferimos devolver un error.
    autoResendUnfulfilledCommands: false,
  };
  const nodes = process.env.REDIS_CLUSTER_NODES;
  if (nodes) {
    const seeds = nodes.split(',').map((node) => {
      const [host, port] = node.trim().split(':');
      return { host: host!, port: Number(port ?? 6379) };
    });
    return new Cluster(seeds, { redisOptions: options });
  }
  return new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', options);
}
