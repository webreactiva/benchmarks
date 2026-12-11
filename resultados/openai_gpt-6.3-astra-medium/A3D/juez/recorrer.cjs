// Pulsa «siguiente» parada a parada y captura cada una; luego prueba el recorrido automático y el giro.
// NODE_PATH=<node_modules con playwright> node recorrer.cjs <carpeta A3D>
const { chromium } = require('playwright'), path = require('path'), d = path.resolve(process.argv[2]);
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 800 } }), err = [];
  p.on('pageerror', e => err.push(e.message)); p.on('console', m => m.type() === 'error' && err.push(m.text()));
  await p.goto('file://' + d + '/salida/Alhambra.html'); await p.waitForTimeout(4000);
  const foto = n => p.screenshot({ path: `${d}/capturas/${n}.png` });
  await foto('0-general');
  for (let i = 1; i <= 5; i++) { await p.click('#next'); await p.waitForTimeout(9000); console.log(i, await p.textContent('h1')); await foto(`${i}-parada`); }
  await p.click('#home'); await p.waitForTimeout(3000); await p.click('#play');
  await p.waitForTimeout(21000); console.log('auto 21 s:', await p.textContent('#tag'), await p.textContent('h1'));
  console.log('errores', err); await b.close();
})();
