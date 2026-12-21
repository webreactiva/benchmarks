// node juez/muros.cjs: recorre los puntos de la ruta y pregunta a la propia función de colisiones de la página si hay un muro entre uno y el siguiente
const { chromium } = require('playwright'); const path = require('path');
(async () => { const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file://' + path.join(__dirname, '../salida/alhambra-3d.html')); await p.waitForTimeout(2500);
  console.log(JSON.stringify(await p.evaluate(() => { const A = window.__alhambra, P = A.path, mal = [];
    for (let i = 1; i < P.length; i++) { const a = P[i - 1], c = P[i]; if (A.blocked(a.x, a.z, c.x - a.x, c.z - a.z)) mal.push([+a.x.toFixed(1), +a.z.toFixed(1)]); }
    return { tramos: P.length - 1, chocan: mal, control_muro: A.blocked(0, 0, 0, -8) }; })));
  await b.close(); })();
