// node juez/jugar.mjs <copia-de-salida> <carpeta-capturas>
// Juega arrastrando fichas en la mesa. Para cada mezcla despeja la mesa, saca las dos fichas del inventario (clic) y
// arrastra la segunda sobre la primera: Código + Diseño, IA + IA, Código + IA, Datos + Diseño, Frontend + IA, Visualización + Frontend y una mezcla sin receta, Blog + Red neuronal
// (modo infinito). Cierra la ficha de descubrimiento si sale. Luego la búsqueda, una pista y una recarga para ver si guarda.
import { createRequire } from 'module';
import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [dir, out] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on('pageerror', e => errs.push(e.message));
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('dialog', d => d.accept());
await p.goto('file://' + path.resolve(dir, 'index.html'));
await p.waitForTimeout(1500);
const cierraDialogos = async () => {
  for (const id of ['#continueDiscovery', '#detailsClose']) {
    const l = p.locator(id);
    if (await l.isVisible().catch(() => false)) { await l.click(); await p.waitForTimeout(300); }
  }
};
const inventario = async () => p.locator('#inventory .element-name').allTextContents();
async function mezcla(a, c, foto) {
  await cierraDialogos();
  await p.click('#clearBoardButton'); await p.waitForTimeout(400);
  for (const n of [a, c]) {
    await p.locator('#inventory .element-card').filter({ has: p.locator('.element-name', { hasText: new RegExp(`^${n}$`) }) }).first().click();
    await p.waitForTimeout(400);
  }
  const t = p.locator('#tokenLayer .board-token');
  const n = await t.count();
  const A = await t.nth(n - 1).boundingBox(), B = await t.nth(n - 2).boundingBox();
  await p.mouse.move(A.x + A.width / 2, A.y + A.height / 2);
  await p.mouse.down();
  await p.mouse.move(B.x + B.width / 2, B.y + B.height / 2, { steps: 15 });
  await p.mouse.up();
  await p.waitForTimeout(1200);
  if (foto) await p.screenshot({ path: `${out}/${foto}.png` });
  const descubierto = await p.locator('#discoveryName').isVisible().catch(() => false) ? await p.textContent('#discoveryName') : null;
  await cierraDialogos();
  return [`${a} + ${c}`, await p.locator('#tokenLayer .token-name').allTextContents(), descubierto];
}
const log = [];
log.push(await mezcla('Código', 'Diseño'));
log.push(await mezcla('IA', 'IA'));
log.push(await mezcla('Código', 'IA', 'programa-con-ia'));
log.push(await mezcla('Datos', 'Diseño'));
log.push(await mezcla('Frontend', 'IA'));
log.push(await mezcla('Visualización', 'Frontend'));
log.push(await mezcla('Blog', 'Red neuronal', 'sin-receta')); // par sin receta
await p.fill('#searchInput', 'pro'); await p.waitForTimeout(400);
const busqueda = await inventario();
await p.fill('#searchInput', ''); await p.waitForTimeout(300);
await p.click('#hintButton'); await p.waitForTimeout(800);
await p.screenshot({ path: out + '/pista.png' });
const antes = await p.textContent('#progressText');
await p.reload(); await p.waitForTimeout(1500);
const despues = await p.textContent('#progressText');
await p.screenshot({ path: out + '/tras-recargar.png' });
console.log(JSON.stringify({ log, busqueda, antes, despues, inventario: await inventario(), errores: errs }, null, 1));
await b.close();
