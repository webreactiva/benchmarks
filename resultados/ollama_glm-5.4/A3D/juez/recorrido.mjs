// node juez/recorrido.mjs <copia-de-salida> <carpeta-capturas>
// Mide fps, pulsa «Comenzar la visita» (arranca el tour automático) y captura a los 10 s y cuando aparece la ficha de la
// primera parada. Después salta a cada parada desde el itinerario, espera a que acabe el vuelo de cámara (la ficha #card
// se muestra al llegar) y captura. Por último, la vista general. Render por software (~1-3 fps) y dt limitado a 0,05:
// un vuelo de 3,2 s de escena tarda bastante más en tiempo real.
import { createRequire } from 'module';
import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [dir, out] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on('pageerror', e => errs.push(e.message));
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('file://' + path.resolve(dir, 'alhambra-ruta-3d.html'));
await p.waitForTimeout(5000);
const fps = await p.evaluate(() => new Promise(r => {
  let n = 0; const t0 = performance.now();
  const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); };
  requestAnimationFrame(f);
}));
const ficha = async () => [await p.textContent('#cardStep'), await p.textContent('#cardTitle')];
const llega = async () => {
  const t0 = Date.now();
  await p.waitForFunction(() => document.getElementById('card').classList.contains('show'), null, { timeout: 240000 }).catch(() => {});
  await p.waitForTimeout(1500);
  return Math.round((Date.now() - t0) / 1000);
};
const res = { fps };
await p.click('#btnStart');
await p.waitForTimeout(10000);
await p.screenshot({ path: out + '/auto-10s.png' });
res.auto_llegada_s = await llega();
res.auto_parada = await ficha();
await p.screenshot({ path: out + '/auto-parada-1.png' });
// el tour sigue solo: espera a que cambie de parada
const t1 = Date.now();
await p.waitForFunction(() => document.getElementById('cardTitle').textContent !== 'Puerta de la Justicia'
  && document.getElementById('card').classList.contains('show'), null, { timeout: 300000 }).catch(() => {});
res.auto_segunda_s = Math.round((Date.now() - t1) / 1000);
res.auto_segunda = await ficha();
await p.screenshot({ path: out + '/auto-parada-2.png' });
await p.click('#btnTour'); // pausa
const items = p.locator('#stops li');
res.paradas = await items.count();
for (let i = 2; i < res.paradas; i++) {
  await items.nth(i).click();
  await p.waitForTimeout(500);
  res[`parada-${i + 1}`] = { s: await llega(), ficha: await ficha() };
  await p.screenshot({ path: `${out}/parada-${i + 1}.png` });
}
await p.click('#btnReset');
await p.waitForTimeout(60000);
await p.screenshot({ path: out + '/general.png' });
res.errores = errs;
console.log(JSON.stringify(res, null, 1));
await b.close();
