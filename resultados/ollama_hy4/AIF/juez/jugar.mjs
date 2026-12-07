// node juez/jugar.mjs <copia-de-salida> <carpeta-capturas>
// Juega arrastrando fichas en la mesa. Para cada mezcla limpia la mesa, saca las dos fichas de la lista (clic) y arrastra
// la segunda sobre la primera: Café + Micrófono, Micrófono + Pantuflas, Café + Teclado, Podcast + Código, IA + Código,
// Teclado + Teclado (receta de iguales) y dos sin receta, Podcast + Teclado y Web Reactiva + Café (modo infinito). Luego la búsqueda, una pista y una recarga.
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
const cierra = async () => { if (await p.locator('#backdrop.open').count()) { await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
  if (await p.locator('#backdrop.open').count()) { await p.locator('#modal button').last().click(); await p.waitForTimeout(300); } };
await cierra();
const mesa = async () => p.locator('#board .board-card').evaluateAll(els => els.map(e => e.dataset.name));
async function mezcla(a, c, foto) {
  await cierra();
  await p.click('#btnClear'); await p.waitForTimeout(300); await cierra();
  for (const n of [a, c]) {
    await p.fill('#search', ''); await p.waitForTimeout(150);
    await p.locator(`#list .chip[data-name="${n}"] .nm`).first().click();
    await p.waitForTimeout(300);
  }
  const cards = p.locator('#board .board-card');
  const n = await cards.count();
  const A = await cards.nth(n - 2).boundingBox(), B = await cards.nth(n - 1).boundingBox();
  await p.mouse.move(B.x + B.width / 2, B.y + B.height / 2); await p.mouse.down();
  await p.mouse.move(A.x + A.width / 2, A.y + A.height / 2, { steps: 15 }); await p.mouse.up();
  await p.waitForTimeout(1000);
  if (foto) await p.screenshot({ path: `${out}/${foto}.png` });
  const aviso = await p.locator('#toasts').innerText().catch(() => '');
  return [`${a} + ${c}`, await mesa(), aviso.replace(/\s+/g, ' ').slice(0, 120)];
}
const log = [];
log.push(await mezcla('Café', 'Micrófono', 'cafe-microfono'));
log.push(await mezcla('Micrófono', 'Pantuflas'));
log.push(await mezcla('Café', 'Teclado'));
log.push(await mezcla('Podcast', 'Código'));
log.push(await mezcla('IA', 'Código', 'ia-codigo'));
log.push(await mezcla('Teclado', 'Teclado')); // dos iguales, tiene receta
log.push(await mezcla('Podcast', 'Teclado', 'sin-receta')); // sin receta
log.push(await mezcla('Web Reactiva', 'Café')); // sin receta
await p.fill('#search', 'pod'); await p.waitForTimeout(400);
const busqueda = await p.locator('#list .chip').evaluateAll(els => els.map(e => e.dataset.name));
await p.fill('#search', '');
await p.click('#btnHint'); await p.waitForTimeout(800);
await p.screenshot({ path: out + '/pista.png' });
const pista = (await p.locator('#modal, #toasts').allInnerTexts()).join(' ').replace(/\s+/g, ' ').slice(0, 200);
await cierra();
const antes = await p.textContent('#topCount');
await p.reload(); await p.waitForTimeout(1500);
const despues = await p.textContent('#topCount');
await p.screenshot({ path: out + '/tras-recargar.png' });
console.log(JSON.stringify({ log, busqueda, pista, antes, despues, errores: errs }, null, 1));
await b.close();
