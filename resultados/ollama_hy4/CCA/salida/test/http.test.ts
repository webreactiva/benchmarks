import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';
import { makeHarness, type Harness } from './helpers.js';

interface CreatedCart {
  id: string;
  cartToken: string;
  version: number;
  items: { sku: string; quantity: number }[];
  totals: { subtotalMinor: number; grandTotalMinor: number };
}

async function createCart(h: Harness): Promise<CreatedCart> {
  const res = await h.app.inject({ method: 'POST', url: '/v1/carts', payload: {} });
  assert.equal(res.statusCode, 201);
  return res.json() as CreatedCart;
}

function guestHeaders(token: string, extra: Record<string, string> = {}): Record<string, string> {
  return { 'x-cart-token': token, ...extra };
}

test('API: crear, autorizar, añadir y consultar', async (t) => {
  const h = await makeHarness();
  t.after(() => h.close());
  const cart = await createCart(h);

  const noAuth = await h.app.inject({ method: 'GET', url: `/v1/carts/${cart.id}` });
  assert.equal(noAuth.statusCode, 401);
  assert.equal(noAuth.json().error.code, 'UNAUTHORIZED');

  const own = await h.app.inject({
    method: 'GET',
    url: `/v1/carts/${cart.id}`,
    headers: guestHeaders(cart.cartToken),
  });
  assert.equal(own.statusCode, 200);
  assert.equal((own.json() as CreatedCart).id, cart.id);

  const added = await h.app.inject({
    method: 'POST',
    url: `/v1/carts/${cart.id}/items`,
    headers: guestHeaders(cart.cartToken),
    payload: { sku: 'SKU-MUG', quantity: 2 },
  });
  assert.equal(added.statusCode, 200);
  assert.equal((added.json() as CreatedCart).totals.subtotalMinor, 2_500);

  const read = await h.app.inject({
    method: 'GET',
    url: `/v1/carts/${cart.id}`,
    headers: guestHeaders(cart.cartToken),
  });
  assert.equal((read.json() as CreatedCart).items[0]?.quantity, 2);
});

test('API: validación, SKU inexistente e idempotencia por cabecera', async (t) => {
  const h = await makeHarness();
  t.after(() => h.close());
  const cart = await createCart(h);

  const invalid = await h.app.inject({
    method: 'POST',
    url: `/v1/carts/${cart.id}/items`,
    headers: guestHeaders(cart.cartToken),
    payload: { sku: 'SKU-MUG', quantity: -3 },
  });
  assert.equal(invalid.statusCode, 400);
  assert.equal(invalid.json().error.code, 'VALIDATION_ERROR');

  const unknown = await h.app.inject({
    method: 'POST',
    url: `/v1/carts/${cart.id}/items`,
    headers: guestHeaders(cart.cartToken),
    payload: { sku: 'SKU-NADA', quantity: 1 },
  });
  assert.equal(unknown.statusCode, 404);
  assert.equal(unknown.json().error.code, 'PRODUCT_NOT_FOUND');

  const idem = { ...guestHeaders(cart.cartToken), 'idempotency-key': 'req-00000001' };
  const a = await h.app.inject({
    method: 'POST',
    url: `/v1/carts/${cart.id}/items`,
    headers: idem,
    payload: { sku: 'SKU-MUG', quantity: 1 },
  });
  const b = await h.app.inject({
    method: 'POST',
    url: `/v1/carts/${cart.id}/items`,
    headers: idem,
    payload: { sku: 'SKU-MUG', quantity: 1 },
  });
  assert.equal(a.statusCode, 200);
  assert.equal(b.statusCode, 200);
  assert.deepEqual(b.json(), a.json(), 'el reintento devuelve la misma respuesta');
  assert.equal((a.json() as CreatedCart).items[0]?.quantity, 1);
});

test('API: salud, catálogo, token de desarrollo y carrito de usuario', async (t) => {
  const h = await makeHarness();
  t.after(() => h.close());

  assert.equal((await h.app.inject({ method: 'GET', url: '/healthz' })).statusCode, 200);
  const ready = await h.app.inject({ method: 'GET', url: '/readyz' });
  assert.equal(ready.statusCode, 200);
  assert.equal(ready.json().store, 'up');

  const products = await h.app.inject({ method: 'GET', url: '/v1/products' });
  assert.ok(products.json().products.length >= 5);

  const tokenRes = await h.app.inject({
    method: 'POST',
    url: '/v1/auth/dev-token',
    payload: { userId: 'dana' },
  });
  assert.equal(tokenRes.statusCode, 200);
  const token = tokenRes.json().token as string;
  const me = await h.app.inject({
    method: 'GET',
    url: '/v1/carts/me',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(me.statusCode, 200);
  assert.match((me.json() as CreatedCart).id, /^u_[a-f0-9]{24}$/);

  const badToken = await h.app.inject({
    method: 'GET',
    url: '/v1/carts/me',
    headers: { authorization: 'Bearer basura' },
  });
  assert.equal(badToken.statusCode, 401);
});

test('API: flujo completo de fusión invitado -> usuario', async (t) => {
  const h = await makeHarness();
  t.after(() => h.close());
  const guest = await createCart(h);
  await h.app.inject({
    method: 'POST',
    url: `/v1/carts/${guest.id}/items`,
    headers: guestHeaders(guest.cartToken),
    payload: { sku: 'SKU-BOOK', quantity: 2 },
  });

  const tokenRes = await h.app.inject({
    method: 'POST',
    url: '/v1/auth/dev-token',
    payload: { userId: 'erin' },
  });
  const auth = { authorization: `Bearer ${tokenRes.json().token as string}` };
  const userCart = (await h.app.inject({ method: 'GET', url: '/v1/carts/me', headers: auth })).json() as CreatedCart;
  await h.app.inject({
    method: 'POST',
    url: `/v1/carts/${userCart.id}/items`,
    headers: auth,
    payload: { sku: 'SKU-BOOK', quantity: 1 },
  });

  const merged = await h.app.inject({
    method: 'POST',
    url: '/v1/carts/me/merge',
    headers: auth,
    payload: { guestCartId: guest.id, guestToken: guest.cartToken },
  });
  assert.equal(merged.statusCode, 200);
  assert.equal((merged.json() as CreatedCart).items[0]?.quantity, 3);

  const gone = await h.app.inject({
    method: 'GET',
    url: `/v1/carts/${guest.id}`,
    headers: guestHeaders(guest.cartToken),
  });
  assert.equal(gone.statusCode, 404);
});

test('API: checkout y rate limiting con respuesta 429', async (t) => {
  const h = await makeHarness();
  t.after(() => h.close());
  const cart = await createCart(h);
  const checkout = await h.app.inject({
    method: 'POST',
    url: `/v1/carts/${cart.id}/checkout`,
    headers: guestHeaders(cart.cartToken),
  });
  assert.equal(checkout.statusCode, 200);
  assert.equal(checkout.json().ready, false);

  const limited = await makeHarness({}, {
    ...loadConfig({ NODE_ENV: 'test' }),
    rateLimit: { capacity: 2, refillPerSecond: 0.001 },
  });
  t.after(() => limited.close());
  const first = await limited.app.inject({ method: 'GET', url: '/v1/products' });
  const second = await limited.app.inject({ method: 'GET', url: '/v1/products' });
  const third = await limited.app.inject({ method: 'GET', url: '/v1/products' });
  assert.equal(first.statusCode, 200);
  assert.equal(second.statusCode, 200);
  assert.equal(third.statusCode, 429);
  assert.equal(third.json().error.code, 'RATE_LIMITED');
  assert.ok(Number(third.headers['retry-after']) >= 1);
});
