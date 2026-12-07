import test from 'node:test';
import assert from 'node:assert/strict';
import type { CartEvent } from '../src/domain/types.js';
import type { Caller } from '../src/application/cart-service.js';
import { InMemoryEventBus } from '../src/adapters/memory.js';
import { makeHarness } from './helpers.js';

const guestCaller = (secret: string): Caller => ({ kind: 'guest', secret });
const userCaller = (userId: string): Caller => ({ kind: 'user', userId });

test('crear carrito invitado, autorizar por token y rechazar terceros', async (t) => {
  const h = await makeHarness();
  t.after(() => h.close());
  const { view, cartToken } = await h.wiring.service.createGuestCart('EUR');
  assert.equal(view.ownerKind, 'guest');
  assert.equal(view.items.length, 0);
  assert.ok(cartToken.length > 20);

  const own = await h.wiring.service.getCart(view.id, guestCaller(cartToken));
  assert.equal(own.id, view.id);
  await assert.rejects(
    () => h.wiring.service.getCart(view.id, guestCaller('token-incorrecto')),
    /Token de carrito no válido/,
  );
  await assert.rejects(
    () => h.wiring.service.getCart(view.id, userCaller('alice')),
    /Token de carrito no válido/,
  );
});

test('alta de producto, precios de servidor e idempotencia', async (t) => {
  const h = await makeHarness();
  t.after(() => h.close());
  const { view, cartToken } = await h.wiring.service.createGuestCart();
  const caller = guestCaller(cartToken);
  const s = h.wiring.service;

  const first = await s.addItem(view.id, caller, {
    sku: 'SKU-TSHIRT-BLK',
    quantity: 1,
    idempotencyKey: 'abc-12345678',
  });
  assert.equal(first.items[0]?.quantity, 1);
  assert.equal(first.totals.subtotalMinor, 1_990);
  assert.equal(first.version, 2);

  // Reintento con la MISMA clave: devuelve la respuesta cacheada, no suma otra unidad.
  const replay = await s.addItem(view.id, caller, {
    sku: 'SKU-TSHIRT-BLK',
    quantity: 1,
    idempotencyKey: 'abc-12345678',
  });
  assert.deepEqual(replay, first);
  assert.equal((await s.getCart(view.id, caller)).items[0]?.quantity, 1);

  // Misma clave con otro payload => conflicto explícito.
  await assert.rejects(
    () =>
      s.addItem(view.id, caller, {
        sku: 'SKU-MUG',
        quantity: 1,
        idempotencyKey: 'abc-12345678',
      }),
    /otro payload/,
  );

  // Sin idempotencia, cada alta suma.
  const third = await s.addItem(view.id, caller, { sku: 'SKU-TSHIRT-BLK', quantity: 2 });
  assert.equal(third.items[0]?.quantity, 3);
  assert.equal(third.totals.subtotalMinor, 5_970);

  await assert.rejects(
    () => s.addItem(view.id, caller, { sku: 'SKU-NO-EXISTE', quantity: 1 }),
    /PRODUCT_NOT_FOUND|no encontrado/,
  );
});

test('se publican eventos con versiones crecientes e IDs únicos', async (t) => {
  const h = await makeHarness();
  t.after(() => h.close());
  const events: CartEvent[] = [];
  h.wiring.localBus.subscribe((e) => {
    events.push(e);
  });
  const { view, cartToken } = await h.wiring.service.createGuestCart();
  const caller = guestCaller(cartToken);
  await h.wiring.service.addItem(view.id, caller, { sku: 'SKU-MUG', quantity: 1 });
  await h.wiring.service.setQuantity(view.id, caller, { sku: 'SKU-MUG', quantity: 3 });
  await (h.wiring.localBus as InMemoryEventBus).drain();

  assert.deepEqual(
    events.map((e) => e.type),
    ['cart.created', 'cart.item_added', 'cart.item_updated'],
  );
  assert.deepEqual(events.map((e) => e.version), [1, 2, 3]);
  assert.equal(new Set(events.map((e) => e.eventId)).size, 3);
  assert.ok(events.every((e) => e.cartId === view.id));
  assert.equal(events[1]?.payload['sku'], 'SKU-MUG');
});

test('carrito de usuario: ID determinista y get-or-create sin perder contenido', async (t) => {
  const h = await makeHarness();
  t.after(() => h.close());
  const caller = userCaller('alice');
  const first = await h.wiring.service.getOrCreateUserCart(caller);
  assert.match(first.id, /^u_[a-f0-9]{24}$/);
  await h.wiring.service.addItem(first.id, caller, { sku: 'SKU-MUG', quantity: 2 });
  const again = await h.wiring.service.getOrCreateUserCart(caller);
  assert.equal(again.id, first.id);
  assert.equal(again.items[0]?.quantity, 2);
  assert.equal(again.ownerKind, 'user');
  await assert.rejects(
    () => h.wiring.service.getCart(first.id, userCaller('otro')),
    /pertenece a otro usuario/,
  );
});

test('fusión invitado -> usuario: atómica, idempotente y con límites', async (t) => {
  const h = await makeHarness();
  t.after(() => h.close());
  const s = h.wiring.service;
  const guest = await s.createGuestCart();
  const gc = guestCaller(guest.cartToken);
  await s.addItem(guest.view.id, gc, { sku: 'SKU-MUG', quantity: 2 });
  await s.addItem(guest.view.id, gc, { sku: 'SKU-BOOK', quantity: 1 });

  const user = userCaller('bob');
  const userCart = await s.getOrCreateUserCart(user);
  await s.addItem(userCart.id, user, { sku: 'SKU-MUG', quantity: 1 });

  await assert.rejects(
    () => s.merge(user, { guestCartId: guest.view.id, guestToken: 'token-malo' }),
    /Token de carrito no válido/,
  );

  const merged = await s.merge(user, { guestCartId: guest.view.id, guestToken: guest.cartToken });
  assert.equal(merged.view.items.find((i) => i.sku === 'SKU-MUG')?.quantity, 3);
  assert.equal(merged.view.items.find((i) => i.sku === 'SKU-BOOK')?.quantity, 1);
  assert.equal(await h.wiring.store.get(guest.view.id), null, 'el carrito invitado se borra');

  // Segundo intento: el origen ya no existe => NO se vuelve a sumar.
  const again = await s.merge(user, { guestCartId: guest.view.id, guestToken: guest.cartToken });
  assert.equal(again.view.items.find((i) => i.sku === 'SKU-MUG')?.quantity, 3);
  assert.deepEqual(again.warnings, []);
});

test('cupones, checkout y expiración por TTL', async (t) => {
  const h = await makeHarness();
  t.after(() => h.close());
  const s = h.wiring.service;
  const { view, cartToken } = await s.createGuestCart();
  const caller = guestCaller(cartToken);

  assert.equal((await s.checkout(view.id, caller)).ready, false);

  await s.addItem(view.id, caller, { sku: 'SKU-MUG', quantity: 2 }); // 2.500
  const withCoupon = await s.applyCoupon(view.id, caller, { code: 'welcome10' });
  assert.equal(withCoupon.couponCode, 'WELCOME10');
  assert.equal(withCoupon.totals.discountMinor, 250);
  await assert.rejects(
    () => s.applyCoupon(view.id, caller, { code: 'NOEXISTE' }),
    /COUPON_INVALID|no aplicable|no existe/,
  );

  const checkout = await s.checkout(view.id, caller);
  assert.equal(checkout.ready, true);
  assert.deepEqual(checkout.blockers, []);

  h.clock.advance(31 * 24 * 60 * 60 * 1000);
  await assert.rejects(() => s.getCart(view.id, caller), /CART_NOT_FOUND|no encontrado/);
  await assert.rejects(
    () => s.addItem(view.id, caller, { sku: 'SKU-MUG', quantity: 1 }),
    /CART_NOT_FOUND|no encontrado/,
  );
});

test('se puede retirar una línea cuyo producto desapareció del catálogo', async (t) => {
  const h = await makeHarness();
  t.after(() => h.close());
  const s = h.wiring.service;
  const { view, cartToken } = await s.createGuestCart();
  const caller = guestCaller(cartToken);
  await s.addItem(view.id, caller, { sku: 'SKU-MUG', quantity: 1 });
  h.catalog.remove('SKU-MUG');

  const withWarning = await s.getCart(view.id, caller);
  assert.equal(withWarning.items[0]?.issue, 'unavailable');
  assert.equal(withWarning.totals.subtotalMinor, 0);
  assert.ok(withWarning.warnings.length > 0);

  const removed = await s.removeItem(view.id, caller, { sku: 'SKU-MUG' });
  assert.equal(removed.items.length, 0);
});

test('las peticiones idénticas concurrentes convergen (idempotencia en curso)', async (t) => {
  const h = await makeHarness();
  t.after(() => h.close());
  const { view, cartToken } = await h.wiring.service.createGuestCart();
  const caller = guestCaller(cartToken);
  const results = await Promise.allSettled(
    Array.from({ length: 8 }, () =>
      h.wiring.service.addItem(view.id, caller, {
        sku: 'SKU-MUG',
        quantity: 1,
        idempotencyKey: 'same-key-000001',
      }),
    ),
  );
  assert.ok(results.every((r) => r.status === 'fulfilled'));
  const final = await h.wiring.service.getCart(view.id, caller);
  assert.equal(final.items[0]?.quantity, 1, 'sólo se aplica una vez');
  const bodies = new Set(
    results.map((r) => (r.status === 'fulfilled' ? JSON.stringify(r.value) : '')),
  );
  assert.equal(bodies.size, 1, 'todas las respuestas son idénticas');
});
