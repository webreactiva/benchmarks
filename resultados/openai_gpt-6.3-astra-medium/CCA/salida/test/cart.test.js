import { test } from "node:test";
import assert from "node:assert/strict";
import { openStore } from "../store.js";
import { spawn } from "node:child_process";
import { once } from "node:events";

function setup(t) {
  const store = openStore(":memory:");
  t.after(() => store.close());
  return store;
}
const set = (product, qty, version = 0) => ({
  action: "set",
  product,
  qty,
  version,
});
const pay = ({ version, total }) => ({ action: "checkout", version, total });
test("Importes en céntimos, envío gratis, eliminación y vaciado", (t) => {
  const store = setup(t);
  const { id, data } = store.load();
  assert.equal(data.total, 0);
  const cart = store.change(id, { ...set("coffee", 3), price: 0 });
  assert.equal(cart.total, 4260);
  const free = store.change(id, set("coffee", 4, 1));
  assert.equal(free.total, 5160);
  assert.equal(free.shipping, 0);
  assert.equal(free.lines.length, 1);
  assert.equal(store.change(id, set("coffee", 0, 2)).total, 0);
  store.change(id, set("jam", 1, 3));
  assert.deepEqual(store.change(id, { action: "clear", version: 4 }).lines, []);
});
test("Rechaza cantidades inválidas, acciones y productos desconocidos", (t) => {
  const store = setup(t);
  const { id } = store.load();
  for (const qty of [-1, 0.2, 100, "2", null])
    assert.throws(() => store.change(id, set("oil", qty)));
  assert.throws(() => store.change(id, set("fake", 1)));
  assert.throws(() => store.change(id, { action: "other", version: 0 }));
  assert.throws(() => store.change(id, pay({ version: 0, total: 0 })));
  assert.equal(store.load(id).data.version, 0);
});
test("No cobra dos veces y valida el importe antes de confirmar", (t) => {
  const store = setup(t);
  const { id } = store.load();
  const cart = store.change(id, set("coffee", 1));
  assert.throws(() => store.change(id, { ...pay(cart), total: 1 }));
  const paid = store.change(id, pay(cart));
  assert.ok(paid.order);
  assert.equal(paid.total, 0);
  assert.throws(() => store.change(id, pay(cart)));
  assert.equal(store.load(id).data.products[0].stock, 99);
});
test("Si falta stock, revierte todo el pedido y conserva las líneas", (t) => {
  const store = setup(t);
  const a = store.load().id,
    b = store.load().id;
  store.change(a, set("coffee", 1));
  const cart = store.change(a, set("oil", 3, 1));
  store.change(b, pay(store.change(b, set("oil", 99))));
  const before = store.load(a).data;
  assert.throws(() => store.change(a, pay(cart)), { status: 409 });
  const state = store.load(a).data;
  assert.equal(state.products[0].stock, 100);
  assert.equal(state.lines[1].stock, 1);
  assert.deepEqual(state, before);
});
test("HTTP aísla sesiones y rechaza escrituras simultáneas con la misma versión", async (t) => {
  const server = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, PORT: "0", DB_FILE: ":memory:", DEMO: "0" },
  });
  t.after(() => server.kill());
  const [url] = await once(server.stdout, "data");
  const endpoint = url.toString().trim() + "/api/cart";
  const first = await fetch(endpoint);
  const cookie = first.headers.get("set-cookie").split(";")[0];
  const post = (qty) =>
    fetch(endpoint, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify(set("jam", qty)),
    });
  const results = await Promise.all([post(3), post(4)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal(
    (await (await fetch(endpoint, { headers: { cookie } })).json()).lines
      .length,
    1,
  );
  assert.equal((await (await fetch(endpoint)).json()).lines.length, 0);
});
