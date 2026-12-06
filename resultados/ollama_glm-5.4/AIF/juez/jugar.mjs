// node juez/jugar.mjs <copia-de-salida> <carpeta-capturas>
// Juega arrastrando fichas en el tablero. Para cada mezcla limpia la mesa, saca las dos fichas del inventario (clic; se usan las dos últimas del tablero)
// y arrastra una sobre la otra: HTML + CSS, Comunidad + Micrófono, CSS + JavaScript, Podcast + Café, HTML + HTML y una mezcla
// sin receta, Animación + Manuel Pineda (modo infinito). Luego la búsqueda, una pista y una recarga para ver si guarda.
import { createRequire } from 'module';
import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [dir, out] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on('pageerror', e => errs.push(e.message));
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('file://' + path.resolve(dir, 'alquimia-reactiva.html'));
await p.waitForTimeout(1500);
// cierra la ayuda si aparece al empezar
if (await p.locator('#modal:not(.hidden)').count()) { await p.click('#modal-close'); await p.waitForTimeout(300); }
const inventario = async () => p.locator('#inventory .inv-name').allTextContents();
async function mezcla(a, c, foto) {
  await p.click('#btn-clear'); await p.waitForTimeout(500);
  if (await p.locator('#modal:not(.hidden)').count()) { await p.click('#modal-close'); await p.waitForTimeout(300); }
  for (const n of [a, c]) {
    await p.locator('#inventory .inv-item').filter({ has: p.locator('.inv-name', { hasText: new RegExp(`^${n}$`) }) }).first().click();
    await p.waitForTimeout(500);
  }
  const cards = p.locator('#canvas .card');
  const n = await cards.count(); // el tablero puede traer fichas: se usan las dos últimas que se sacaron
  const A = await cards.nth(n - 2).boundingBox(), B = await cards.nth(n - 1).boundingBox();
  await p.mouse.move(A.x + A.width / 2, A.y + A.height / 2);
  await p.mouse.down();
  await p.mouse.move(B.x + B.width / 2, B.y + B.height / 2, { steps: 15 });
  await p.mouse.up();
  await p.waitForTimeout(1200);
  if (foto) await p.screenshot({ path: `${out}/${foto}.png` });
  return [`${a} + ${c}`, await p.locator('#canvas .card .name').allTextContents()];
}
const log = [];
log.push(await mezcla('HTML', 'CSS'));
log.push(await mezcla('Comunidad', 'Micrófono'));
log.push(await mezcla('CSS', 'JavaScript'));
log.push(await mezcla('Podcast', 'Café', 'podcast-cafe'));
log.push(await mezcla('HTML', 'HTML'));
log.push(await mezcla('Animación', 'Manuel Pineda', 'sin-receta')); // par sin receta
await p.fill('#search', 'pod'); await p.waitForTimeout(400);
const busqueda = await inventario();
await p.fill('#search', '');
await p.click('#btn-hint'); await p.waitForTimeout(800);
await p.screenshot({ path: out + '/pista.png' });
const contador = async () => (await p.textContent('#count-elements'));
const antes = await contador();
await p.reload(); await p.waitForTimeout(1500);
const despues = await contador();
await p.screenshot({ path: out + '/tras-recargar.png' });
console.log(JSON.stringify({ log, busqueda, antes, despues, inventario: await inventario(), errores: errs }, null, 1));
await b.close();
