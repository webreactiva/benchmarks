// node juez.mjs <copia de salida/>: 50 altas a la vez en uno y en dos procesos, precio, entradas raras, reinicio y stock
import { spawn } from 'node:child_process'; import { once } from 'node:events'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const dir = path.resolve(process.argv[2]), db = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'juez-')), 'x.sqlite'), vivos = [];
const arranca = async () => { const p = spawn(process.execPath, ['server.js'], { cwd: dir, env: { ...process.env, PORT: '0', DB_FILE: db, DEMO: '0' } }); p.stderr.on('data', d => /Experimental|trace-warn/.test(d) || console.log('stderr', String(d).slice(0, 300))); vivos.push(p); const [u] = await once(p.stdout, 'data'); return String(u).trim(); };
const A = await arranca(), B = await arranca();
const nuevo = async () => { const r = await fetch(A + '/api/cart'); return r.headers.get('set-cookie').split(';')[0]; };
const lee = async (u, c) => (await fetch(u + '/api/cart', { headers: { cookie: c } })).json();
const post = async (u, c, b) => { const r = await fetch(u + '/api/cart', { method: 'POST', headers: { cookie: c, 'content-type': 'application/json' }, body: typeof b === 'string' ? b : JSON.stringify(b) }); return { s: r.status, j: await r.json() }; };
const alta = async (u, c, product) => { for (let i = 1; i <= 500; i++) { const e = await lee(u, c), q = e.lines.find(l => l.product === product)?.qty ?? 0, r = await post(u, c, { action: 'set', product, qty: q + 1, version: e.version }); if (r.s === 200) return i; if (r.s !== 409) throw Error(JSON.stringify(r)); await new Promise(f => setTimeout(f, Math.random() * 20)); } return -1; };
try {
  let c = await nuevo(); const sin = await Promise.all(Array.from({ length: 50 }, (_, i) => post(A, c, { action: 'set', product: 'jam', qty: i + 1, version: 0 })));
  console.log('50 escrituras con la misma versión:', sin.filter(r => r.s === 200).length, 'aceptada,', sin.filter(r => r.s === 409).length, 'con 409, otras', sin.filter(r => ![200, 409].includes(r.s)).length);
  for (const [n, us] of [['1 proceso', [A]], ['2 procesos', [A, B]]]) { c = await nuevo(); const t = Date.now(), v = await Promise.all(Array.from({ length: 50 }, (_, i) => alta(us[i % us.length], c, 'jam'))); const e = await lee(B, c); console.log(`50 altas a la vez, reintentando el 409, ${n}: cantidad`, e.lines[0]?.qty, 'versión', e.version, 'reintentos máx.', Math.max(...v), Date.now() - t, 'ms'); }
  c = await nuevo(); let r = await post(A, c, { action: 'set', product: 'oat', qty: 3, version: 0, price: 1 }); console.log('3 × 2,95 con price:1 del cliente →', r.j.subtotal, 'céntimos');
  for (const b of [{ action: 'set', product: '../x', qty: 1 }, { action: 'set', product: 'oat', qty: -1 }, { action: 'set', product: 'oat', qty: 1.5 }, { action: 'set', product: 'oat', qty: 1e9 }, { action: 'set', product: { a: 1 }, qty: 1 }, { action: 'set', product: 'oat', qty: '2' }]) { r = await post(A, c, { ...b, version: 1 }); console.log(JSON.stringify(b), '→', r.s, r.j.error); }
  for (const b of ['null', '[]', '{', '"x"']) { r = await post(A, c, b); console.log('cuerpo', b, '→', r.s, r.j.error); }
  for (const u of ['/..%2fstore.js', '/../store.js', '/miga.sqlite']) console.log(u, '→', (await fetch(A + u)).status);
  const cs = await Promise.all([1, 2, 3, 4].map(nuevo)), st = []; for (const k of cs) st.push((await post(A, k, { action: 'set', product: 'honey', qty: 40, version: 0 })).j);
  const pg = await Promise.all(cs.map((k, i) => post(i % 2 ? A : B, k, { action: 'checkout', version: 1, total: st[i].total }))); console.log('4 compras de 40 con stock 100, a la vez en 2 procesos:', pg.map(x => x.s), 'stock final', (await lee(A, cs[0])).products.find(p => p.id === 'honey').stock);
  vivos[0].kill(); vivos[1].kill(); await new Promise(f => setTimeout(f, 300)); const C = await arranca(); console.log('tras reiniciar, carrito:', (await lee(C, c)).lines.map(l => l.product + '×' + l.qty));
} finally { vivos.forEach(p => p.kill()); }
