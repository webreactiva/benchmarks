// node juez/recorrido.mjs <copia-de-salida> <carpeta-capturas>
// Mide fps, pulsa ▶ (recorrido automático: el progreso avanza con dt limitado a 0,06, así que con render por software va
// mucho más lento que en un navegador normal) y captura a los 10 s, 60 s y 180 s con la parada que marca la ficha. Luego
// salta a cada parada desde la lista (el vuelo dura 1,5 s de reloj real) y captura; por último, la vista general.
import { createRequire } from 'module';
import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [dir, out] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on('pageerror', e => errs.push(e.message));
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('file://' + path.resolve(dir, 'alhambra-3d.html'));
await p.waitForTimeout(6000);
const fps = await p.evaluate(() => new Promise(r => {
  let n = 0; const t0 = performance.now();
  const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); };
  requestAnimationFrame(f);
}));
const estado = async () => [await p.textContent('#detailCount'), await p.textContent('#detailTitle'), await p.textContent('#progressText')];
const res = { fps };
await p.click('#play');
for (const s of [10, 60, 180]) {
  await p.waitForTimeout((s - (s === 10 ? 0 : s === 60 ? 10 : 60)) * 1000);
  res[`auto_${s}s`] = await estado();
  await p.screenshot({ path: `${out}/auto-${s}s.png` });
}
await p.click('#play'); // pausa
const items = p.locator('#routeList button');
res.paradas = await items.count();
for (let i = 0; i < res.paradas; i++) {
  await items.nth(i).click();
  await p.waitForTimeout(8000);
  res[`parada-${i + 1}`] = await estado();
  await p.screenshot({ path: `${out}/parada-${i + 1}.png` });
}
await p.click('#overview');
await p.waitForTimeout(8000);
await p.screenshot({ path: out + '/general.png' });
res.errores = errs;
console.log(JSON.stringify(res, null, 1));
await b.close();
