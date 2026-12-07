// node juez/jugar.mjs <copia-de-salida> <carpeta-capturas>
// Juega arrastrando fichas en el lienzo. Para cada mezcla quita las fichas del lienzo (no hay botón de limpiar: se borran
// del DOM, el juego no guarda estado de ellas), saca las dos del panel (clic: salen en el mismo sitio, 50,50), separa la
// segunda y la arrastra sobre la primera: HTML + CSS, JavaScript + Lógica, Diseño Web + Interactividad y una sin
// receta, HTML + Lógica. Luego una recarga para ver si guarda.
import { createRequire } from 'module';
import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [dir, out] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on('pageerror', e => errs.push(e.message));
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('file://' + path.resolve(dir, 'web_reactiva_craft.html'));
await p.waitForTimeout(1000);
const panel = async () => (await p.locator('#elements-list .element').allTextContents()).map(t => t.trim());
const lienzo = async () => (await p.locator('#game-canvas .canvas-element').allTextContents()).map(t => t.trim());
const arrastra = async (from, to) => {
  await p.mouse.move(from.x, from.y); await p.mouse.down();
  await p.mouse.move(to.x, to.y, { steps: 15 }); await p.mouse.up(); await p.waitForTimeout(400);
};
async function mezcla(a, c, foto) {
  await p.evaluate(() => document.querySelectorAll('#game-canvas .canvas-element').forEach(e => e.remove()));
  await p.locator('#elements-list .element').filter({ hasText: new RegExp(`\\s${a.replace(/[()]/g, '\\$&')}$`) }).first().click();
  await p.waitForTimeout(300);
  // separa la primera ficha para que no se amontone con la segunda
  let A = await p.locator('#game-canvas .canvas-element').nth(0).boundingBox();
  await arrastra({ x: A.x + A.width / 2, y: A.y + A.height / 2 }, { x: 400, y: 400 });
  await p.locator('#elements-list .element').filter({ hasText: new RegExp(`\\s${c.replace(/[()]/g, '\\$&')}$`) }).first().click();
  await p.waitForTimeout(300);
  const fichas = p.locator('#game-canvas .canvas-element');
  A = await fichas.nth(0).boundingBox(); const B = await fichas.nth(1).boundingBox();
  await arrastra({ x: B.x + B.width / 2, y: B.y + B.height / 2 }, { x: A.x + A.width / 2, y: A.y + A.height / 2 });
  await p.waitForTimeout(500);
  if (foto) await p.screenshot({ path: `${out}/${foto}.png` });
  return [`${a} + ${c}`, await lienzo()];
}
const log = [];
log.push(await mezcla('HTML', 'CSS', 'html-css'));
log.push(await mezcla('JavaScript', 'Lógica'));
log.push(await mezcla('HTML', 'JavaScript'));
log.push(await mezcla('Diseño Web', 'Interactividad', 'frontend'));
log.push(await mezcla('HTML', 'Lógica', 'sin-receta')); // par sin receta
log.push(await mezcla('HTML', 'HTML')); // dos iguales
const antes = await panel();
await p.reload(); await p.waitForTimeout(1000);
const despues = await panel();
console.log(JSON.stringify({ log, panel_antes: antes, panel_tras_recargar: despues, errores: errs }, null, 1));
await b.close();
