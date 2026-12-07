import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';
import { StaticCatalog } from '../src/adapters/catalog.js';
import type { Caller } from '../src/application/cart-service.js';
import { makeHarness } from './helpers.js';

const highRetryRules = { ...loadConfig({ NODE_ENV: 'test' }).rules, maxCasRetries: 100 };

/** Producto sin límite bajo para poder estresar el bucle CAS con muchas escrituras. */
function stressCatalog(): StaticCatalog {
  return new StaticCatalog([
    {
      sku: 'SKU-STRESS',
      name: 'Producto de estrés',
      unitPriceMinor: 100,
      currency: 'EUR',
      available: true,
      maxQuantityPerCart: 1_000,
      taxRateBps: 2_100,
    },
  ]);
}

test('25 altas simultáneas sobre el mismo carrito no pierden actualizaciones', async (t) => {
  const h = await makeHarness({ catalog: stressCatalog() }, { rules: highRetryRules });
  t.after(() => h.close());
  const { view, cartToken } = await h.wiring.service.createGuestCart();
  const caller: Caller = { kind: 'guest', secret: cartToken };

  const results = await Promise.allSettled(
    Array.from({ length: 25 }, () =>
      h.wiring.service.addItem(view.id, caller, { sku: 'SKU-STRESS', quantity: 1 }),
    ),
  );
  const failed = results.filter((r) => r.status === 'rejected');
  assert.equal(failed.length, 0, `fallos: ${JSON.stringify(failed)}`);

  const final = await h.wiring.service.getCart(view.id, caller);
  assert.equal(final.items[0]?.quantity, 25);
  assert.equal(final.totals.subtotalMinor, 100 * 25);
  assert.equal(final.version, 26); // 1 (creación) + 25 escrituras CAS
});

test('dos réplicas sin estado que comparten almacén convergen sin locks', async (t) => {
  const replicaA = await makeHarness({ catalog: stressCatalog() }, { rules: highRetryRules });
  const replicaB = await makeHarness(
    {
      store: replicaA.wiring.store,
      idempotency: replicaA.wiring.idempotency,
      clock: replicaA.clock,
      catalog: replicaA.catalog,
    },
    { rules: highRetryRules },
  );
  t.after(async () => {
    await replicaA.close();
    await replicaB.close();
  });

  const { view, cartToken } = await replicaA.wiring.service.createGuestCart();
  const caller: Caller = { kind: 'guest', secret: cartToken };

  const writes = Array.from({ length: 20 }, (_, i) =>
    (i % 2 === 0 ? replicaA : replicaB).wiring.service.addItem(view.id, caller, {
      sku: 'SKU-STRESS',
      quantity: 1,
    }),
  );
  const results = await Promise.allSettled(writes);
  assert.ok(
    results.every((r) => r.status === 'fulfilled'),
    `réplicas en conflicto: ${JSON.stringify(results.filter((r) => r.status === 'rejected'))}`,
  );
  const final = await replicaB.wiring.service.getCart(view.id, caller);
  assert.equal(final.items[0]?.quantity, 20);
});

test('fusiones concurrentes del mismo carrito invitado se aplican una sola vez', async (t) => {
  const h = await makeHarness({}, { rules: highRetryRules });
  t.after(() => h.close());
  const s = h.wiring.service;
  const guest = await s.createGuestCart();
  const gc: Caller = { kind: 'guest', secret: guest.cartToken };
  await s.addItem(guest.view.id, gc, { sku: 'SKU-MUG', quantity: 4 });

  const user: Caller = { kind: 'user', userId: 'carol' };
  const userCart = await s.getOrCreateUserCart(user);
  await s.addItem(userCart.id, user, { sku: 'SKU-MUG', quantity: 1 });

  const merges = await Promise.allSettled(
    Array.from({ length: 6 }, () =>
      s.merge(user, { guestCartId: guest.view.id, guestToken: guest.cartToken }),
    ),
  );
  assert.ok(merges.every((r) => r.status === 'fulfilled'));
  const final = await s.getCart(userCart.id, user);
  assert.equal(final.items[0]?.quantity, 5, '1 del usuario + 4 del invitado, sin duplicar');
  assert.equal(await h.wiring.store.get(guest.view.id), null);
});
