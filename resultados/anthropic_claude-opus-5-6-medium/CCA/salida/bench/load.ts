// Uso: node bench/load.ts [url]   (requiere el servicio en marcha y los datos de ejemplo)
import { randomUUID } from 'node:crypto';
import autocannon from 'autocannon';

const url = process.argv[2] ?? 'http://localhost:3000';
const skus = ['CAMISETA-M', 'TAZA-01', 'MOCHILA-20L', 'LIBRETA-A5'];
const carts = Array.from({ length: 10_000 }, () => randomUUID());
const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)]!;

const read: autocannon.Request = {
  method: 'GET',
  path: '/v1/cart',
  setupRequest: (req) => ({ ...req, headers: { 'x-cart-id': pick(carts) } }),
};
const write: autocannon.Request = {
  method: 'PUT',
  setupRequest: (req) => ({
    ...req,
    path: `/v1/cart/items/${pick(skus)}`,
    headers: { 'x-cart-id': pick(carts), 'content-type': 'application/json' },
    body: JSON.stringify({ quantity: 1 + Math.floor(Math.random() * 5) }),
  }),
};

// 80 % lecturas, 20 % escrituras.
const result = await autocannon({
  url, connections: 100, duration: 10, requests: [read, read, write, read, read],
});
console.log({
  'peticiones/s': Math.round(result.requests.average),
  'p50 ms': result.latency.p50,
  'p99 ms': result.latency.p99,
  'respuestas no 2xx': result.non2xx,
  errores: result.errors,
});
