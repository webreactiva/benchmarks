// Carga mixta (80 % lecturas, 20 % escrituras) repartida entre una o varias réplicas.
// Uso: npm run load -- http://localhost:3000 [http://localhost:3001 ...]
import autocannon from 'autocannon';

const targets = process.argv.slice(2);
if (targets.length === 0) targets.push('http://localhost:3000');

const carts = await Promise.all(
  Array.from({ length: 1000 }, async (_, i) => {
    const res = await fetch(`${targets[i % targets.length]}/v1/carts`, { method: 'POST' });
    return ((await res.json()) as { id: string }).id;
  }),
);
const pick = () => carts[Math.floor(Math.random() * carts.length)];

const read: autocannon.Request = { method: 'GET', setupRequest: (r) => ({ ...r, path: `/v1/carts/${pick()}` }) };
const write: autocannon.Request = {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ productId: 'sku-taza', quantity: 1 }),
  setupRequest: (r) => ({ ...r, path: `/v1/carts/${pick()}/items` }),
};

const results = await Promise.all(
  targets.map((url) =>
    autocannon({ url, duration: 10, connections: Math.ceil(100 / targets.length), requests: [read, read, read, read, write] }),
  ),
);

let total = 0;
results.forEach((r, i) => {
  total += r.requests.average;
  console.log(
    `${targets[i]}: ${Math.round(r.requests.average)} req/s, p50 ${r.latency.p50} ms, p99 ${r.latency.p99} ms, no-2xx ${r.non2xx}, errores ${r.errors}`,
  );
});
console.log(`Total: ${Math.round(total)} req/s`);
// Los 422 por superar 99 unidades en una línea son esperables en ejecuciones largas.
