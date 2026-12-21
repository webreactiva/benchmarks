// NODE_PATH=$(npm root -g) node juez/paradas.cjs <paradas|tour> [1-3]  (se abre una copia en un temporal; las capturas van a <temporal>/)
// paradas: pulsa cada parada de la lista con el ratón y captura cuando la cámara deja de moverse.
// tour: mide los fotogramas, pulsa «Iniciar», captura a los 10 s y en pleno viaje, y prueba la vista aérea y el paseo libre.
// En este Chromium sin GPU va a pocos fotogramas por segundo y la página limita dt a 0,05 s: el recorrido va a cámara lenta.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const modo = process.argv[2] || 'paradas';
const tmp = path.join(os.tmpdir(), 'a3d-sonnet56-' + modo); fs.mkdirSync(tmp, { recursive: true });
fs.copyFileSync(path.join(__dirname, '../salida/alhambra-3d.html'), path.join(tmp, 'a.html'));
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const err = []; p.on('pageerror', e => err.push(e.message)); p.on('console', m => m.type() === 'error' && err.push(m.text()));
  await p.goto('file://' + path.join(tmp, 'a.html')); await p.waitForTimeout(3000);
  const foto = n => p.screenshot({ path: path.join(tmp, n + '.png') });
  const donde = () => p.evaluate(() => { const A = window.__alhambra, c = A.camera; return { parada: A.state.stop + 1, viajando: A.state.target !== null, s: +A.state.s.toFixed(1), pos: c.position.toArray().map(v => +v.toFixed(1)) }; });
  if (modo === 'paradas') {
    const n = await p.locator('#list button').count();
    const [ini, fin] = (process.argv[3] || '1-' + n).split('-').map(Number); // rango opcional, p. ej. 1-3
    for (let i = fin - 1; i >= ini - 1; i--) { // hacia atrás y a saltos: las lejanas van con fundido; las cercanas, andando
      await p.locator('#list button').nth(i).click({ timeout: 10000 }).catch(e => console.log('no se puede pulsar', i + 1, e.message.slice(0, 150)));
      await p.waitForTimeout(700);
      await p.evaluate(i => { const s = window.__alhambra.state; if (s.target !== null) window.__alhambra.goTo(i, true); }, i);
      await p.waitForTimeout(1500); await foto('p' + (i + 1)); console.log(i + 1, JSON.stringify(await donde()));
    }
  } else {
    console.log('fps', await p.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(); (function f() { n++; performance.now() - t < 4000 ? requestAnimationFrame(f) : r(n / 4); })(); })));
    await p.click('#speed'); await p.click('#play');
    for (let i = 1; i <= 5; i++) { await p.waitForTimeout(8000); console.log('tour', i * 8, 's', JSON.stringify(await donde())); if (i === 1 || i === 5) await foto('tour' + i); }
    await p.click('[data-m=air]'); await p.waitForTimeout(2500); await foto('aerea');
    await p.click('[data-m=walk]'); await p.waitForTimeout(500); const a = await donde();
    await p.keyboard.down('KeyW'); await p.waitForTimeout(4000); await p.keyboard.up('KeyW'); console.log('paseo', JSON.stringify([a.pos, (await donde()).pos])); await foto('paseo');
  }
  console.log('errores', err, tmp); await b.close();
})();
