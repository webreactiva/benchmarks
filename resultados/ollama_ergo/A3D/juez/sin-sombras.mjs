// node juez/sin-sombras.mjs <copia-de-salida> <carpeta-capturas>
// Comprobación del juez: las rayas que cubren la maqueta parecen «shadow acne». Se abre una copia con el mapa de sombras
// desactivado y se capturan la vista general y la parada de los Leones, para ver si las rayas son de las sombras (y del
// render por software) o de la geometría. No cambia la nota por sí sola: es para saber qué se está viendo.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [dir, out] = process.argv.slice(2);
const f = path.resolve(dir, 'alhambra-3d.html');
const copia = path.resolve(dir, 'sin-sombras.html');
fs.writeFileSync(copia, fs.readFileSync(f, 'utf8').replace('renderer.shadowMap.enabled = true;', 'renderer.shadowMap.enabled = false;'));
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto('file://' + copia);
await p.waitForTimeout(6000);
await p.click('#overview');
await p.waitForTimeout(8000);
await p.screenshot({ path: out + '/sin-sombras-general.png' });
await p.locator('#routeList button').nth(4).click();
await p.waitForTimeout(8000);
await p.screenshot({ path: out + '/sin-sombras-leones.png' });
await b.close();
