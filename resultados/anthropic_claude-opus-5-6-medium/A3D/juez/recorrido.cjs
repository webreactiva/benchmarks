// NODE_PATH=$(npm root -g) node juez/recorrido.cjs <vuelo|pie> <1-5>   captura esas paradas en ese modo de cámara
// NODE_PATH=$(npm root -g) node juez/recorrido.cjs tour <vuelo|pie> [ms por fotograma, 50]    recorre la visita guiada entera y busca muros
// Sin GPU cada fotograma tarda segundos, así que se abre una COPIA con dos cambios: el bucle de la página se puede
// llamar con un reloj simulado (pasos de 0,05 s, su propio tope) y se puede saltar el dibujo. La lógica es la suya.
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), os = require('os');
const [modo, arg] = process.argv.slice(2);
const tmp = path.join(os.tmpdir(), 'a3d-opus56'); fs.mkdirSync(tmp, { recursive: true });
let h = fs.readFileSync(path.join(__dirname, '../salida/alhambra.html'), 'utf8');
const cambia = (a, b) => { if (h.split(a).length !== 2) throw Error('no encaja: ' + a); h = h.replace(a, () => b); };
cambia('reflect();R.render(S,cam);rotulos();\n const q', 'if(!window.__sin){reflect();R.render(S,cam)}rotulos();\n const q');
cambia("$('carga').remove();", "$('carga').remove();window.__j={cuadro,cam,S,P,LEN,est:()=>({s,act,play,modo})};");
const f = path.join(tmp, `${modo}-${arg}.html`); fs.writeFileSync(f, h);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const err = []; p.on('pageerror', e => err.push(e.message)); p.on('console', m => m.type() === 'error' && err.push(m.text()));
  await p.addInitScript(() => { const r = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = c => window.__j ? 0 : r(c); window.__sin = true; window.__t = 1000; window.__dt = 50; window.__pasa = n => { for (let i = 0; i < n; i++) window.__j.cuadro(window.__t += window.__dt); }; });
  await p.goto('file://' + f); await p.waitForFunction(() => window.__j, null, { timeout: 60000 });
  const foto = async n => { await p.evaluate(() => { window.__sin = false; window.__pasa(1); window.__sin = true; }); await p.screenshot({ path: path.join(tmp, n + '.png'), timeout: 90000 }); };
  if (modo !== 'tour') { await p.click('#empezar'); await p.click('#play'); } // los modos no se ven hasta salir de la portada
  if (modo === 'en') { // en <s,s,...>: vista a pie en esos metros de la ruta
    await p.click('[data-modo=pie]');
    for (const s of arg.split(',')) { const L = await p.evaluate(() => window.__j.LEN), c = await p.locator('#linea').boundingBox();
      await p.evaluate(([x, y]) => document.getElementById('linea').onclick({ clientX: x, clientY: y }), [c.x + c.width * s / L, c.y + 2]); await p.evaluate(() => window.__pasa(120)); await foto('en' + s); }
  } else if (modo !== 'tour') {
    const [a, z] = arg.split('-').map(Number); await p.evaluate(() => window.__pasa(5)); await p.click(`[data-modo=${modo}]`);
    for (let i = a; i <= z; i++) {
      const antes = await p.evaluate(() => window.__j.est().s);
      const ok = await p.locator('.hito').nth(i - 1).click({ timeout: 4000 }).then(() => 'clic', e => 'NO SE PUEDE PULSAR ' + e.message.match(/<.*intercepts.*/));
      if (ok !== 'clic') await p.locator('.hito').nth(i - 1).evaluate(e => e.click());
      await p.evaluate(() => window.__pasa(20)); const medio = await p.evaluate(() => window.__j.est().s);
      await p.evaluate(() => window.__pasa(260)); await foto(`${modo}${i}`);
      console.log(modo, i, ok, 's', antes.toFixed(0), '→', medio.toFixed(0), '→', (await p.evaluate(() => window.__j.est().s)).toFixed(0), await p.textContent('#nom'));
    }
  } else {
    await p.click('#empezar'); if (arg === 'pie') await p.click('[data-modo=pie]').then(() => 0);
    if (process.argv[4]) await p.evaluate(ms => { window.__dt = ms; }, +process.argv[4]);
    const r = await p.evaluate(() => { const J = window.__j, llegadas = [], cam = []; let prev = -1, ult = null, n = 0;
      if (!J.est().play) document.getElementById('play').click();
      while (n < 60000 && (J.est().play || n < 5)) { window.__pasa(1); n++; const e = J.est();
        const par = J.P.findIndex(q => Math.abs(q.s - e.s) < 1e-6); if (par >= 0 && par !== prev) { llegadas.push([par + 1, +(n * window.__dt / 1000).toFixed(0)]); prev = par; }
        const c = J.cam.position; if (!ult || Math.hypot(c.x - ult.x, c.y - ult.y, c.z - ult.z) > 2) { ult = c.clone(); ult.s = e.s; ult.velo = +document.getElementById('velo').style.opacity; cam.push(ult); } }
      const rc = new THREE.Raycaster(), d = new THREE.Vector3(), mal = [], mallas = [];
      J.S.updateMatrixWorld(true); J.S.traverse(o => { if (o.isMesh && !o.material.transparent && !(o.material.isShaderMaterial)) mallas.push(o); });
      const t0 = performance.now(); let probados = 0;
      for (let i = 1; i < cam.length && performance.now() - t0 < 80000; i++) { d.subVectors(cam[i], cam[i - 1]); const L = d.length(); rc.set(cam[i - 1], d.normalize()); rc.near = 0; rc.far = L; rc.camera = J.cam; probados++;
        const x = rc.intersectObjects(mallas, false)[0]; if (x) mal.push([i, 's=' + cam[i].s.toFixed(0), 'velo=' + cam[i].velo.toFixed(2), x.object.isInstancedMesh ? 'inst' : 'malla', mallas.indexOf(x.object), ...x.point.toArray().map(v => +v.toFixed(1))]); }
      return { segundos: n * window.__dt / 1000, fin: J.est(), LEN: J.LEN, llegadas, tramos: cam.length - 1, probados, chocan: mal.length, mal: mal.slice(0, 40), mallas: mallas.length }; });
    console.log(JSON.stringify(r));
  }
  console.log('errores', err); await b.close();
})();
