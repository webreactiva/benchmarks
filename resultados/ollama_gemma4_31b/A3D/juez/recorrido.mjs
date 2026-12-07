// node juez/recorrido.mjs <copia-de-salida> <carpeta-capturas>
// No hay tour automático: se pulsa cada parada en la lista y se captura cuando la cámara llega (lerp 0,05 por fotograma;
// se espera a que deje de moverse). Luego se arrastra el ratón para girar y se mira si la vista se queda o vuelve sola.
import { createRequire } from 'module';
import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [dir, out] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on('pageerror', e => errs.push(e.message));
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('file://' + path.resolve(dir, 'ruta_alhambra_3d.html'));
await p.waitForTimeout(2000);
const cam = () => p.evaluate(() => camera.position.toArray().map(v => +v.toFixed(1)));
const quieta = async () => { // espera a que la cámara deje de moverse (como mucho 60 s)
  let a = await cam();
  for (let i = 0; i < 60; i++) { await p.waitForTimeout(1000); const c = await cam(); if (c.every((v, k) => Math.abs(v - a[k]) < 0.05)) return c; a = c; }
  return a;
};
const fps = await p.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t < 3000 ? requestAnimationFrame(f) : r(n / 3); }; requestAnimationFrame(f); }));
const paradas = [];
for (const i of [0, 1, 2, 3, 4]) {
  await p.click('#btn' + i);
  const c = await quieta();
  const nombre = await p.textContent('#btn' + i);
  await p.screenshot({ path: `${out}/parada-${i + 1}.png` });
  paradas.push({ parada: nombre, camara: c, mira_a: await p.evaluate(() => controls.target.toArray().map(v => +v.toFixed(1))) });
}
// Girar con el ratón y ver si la vista se queda
const antes = await cam();
await p.mouse.move(800, 500); await p.mouse.down(); await p.mouse.move(1100, 450, { steps: 20 }); await p.mouse.up();
const justo = await cam();
const despues = await quieta();
console.log(JSON.stringify({ fps, paradas, girar: { antes, justo_tras_girar: justo, al_rato: despues }, errores: errs }, null, 1));
await b.close();
