// node juez/recorrido.mjs <copia-de-salida> <carpeta-capturas>
// Mide los fps, deja correr el recorrido automático y captura a los 10 s y cuando cambia de parada; luego abre la
// parada del Patio de los Leones con su enlace (#p=6), y otras intermedias con el itinerario, esperando a que la ficha
// diga que se contempla la parada; al final, la vista aérea.
import { createRequire } from 'module';
import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [dir, out] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on('pageerror', e => errs.push(e.message));
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
const url = 'file://' + path.resolve(dir, 'alhambra-3d.html');
const ficha = async () => ({
  parada: await p.textContent('#infoName'), progreso: await p.textContent('#infoProgress'), estado: await p.textContent('#infoState'),
});
const llega = async (max = 120) => { // espera a que la cámara se ponga en marcha y luego a que la ficha diga que contempla la parada
  for (let i = 0; i < 5 && /Contemplando/i.test(await p.textContent('#infoState')); i++) await p.waitForTimeout(1000);
  for (let i = 0; i < max; i++) { if (/Contemplando/i.test(await p.textContent('#infoState'))) return i; await p.waitForTimeout(1000); }
  return -1;
};
await p.goto(url);
await p.waitForTimeout(1500);
const fps = await p.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t < 3000 ? requestAnimationFrame(f) : r(n / 3); }; requestAnimationFrame(f); }));
await p.waitForTimeout(10000 - 4500);
await p.screenshot({ path: out + '/a-los-10s.png' });
const log = [{ momento: '10 s', ...(await ficha()) }];
// espera a que el recorrido automático pase a la parada 2 y llegue
let t0 = Date.now();
while (Date.now() - t0 < 180000 && !/Parada 2/.test(await p.textContent('#infoProgress'))) await p.waitForTimeout(1000);
const s2 = await llega();
await p.screenshot({ path: out + '/auto-parada-2.png' });
log.push({ momento: `auto: parada 2 a los ${Math.round((Date.now() - t0) / 1000)} s`, segundos_hasta_contemplar: s2, ...(await ficha()) });
// Patio de los Leones por su enlace
await p.goto(url + '#p=6'); await p.reload(); await p.waitForTimeout(1500); // el enlace solo se lee al cargar
const s6 = await llega();
await p.screenshot({ path: out + '/leones.png' });
log.push({ momento: 'enlace #p=6', segundos_hasta_contemplar: s6, ...(await ficha()) });
// Otras paradas desde el itinerario
// La parada 10 no se puede pulsar a 1280×800: el minimapa tapa el final del itinerario. Se abre con su enlace.
const tapada = await p.locator('#stopsList > *').nth(9).click({ trial: true, timeout: 3000 }).then(() => false, () => true);
for (const n of [3, 4, 10]) {
  if (n === 10) { await p.goto(url + '#p=10'); await p.reload(); } else await p.locator('#stopsList > *').nth(n - 1).click();
  await p.waitForTimeout(1500);
  const s = await llega();
  await p.screenshot({ path: `${out}/parada-${n}.png` });
  log.push({ momento: `itinerario: parada ${n}`, segundos_hasta_contemplar: s, ...(await ficha()) });
}
await p.click('#btnAerial'); await p.waitForTimeout(6000);
await p.screenshot({ path: out + '/aerea.png' });
console.log(JSON.stringify({ fps, parada_10_tapada_por_el_minimapa: tapada, log, errores: errs }, null, 1));
await b.close();
