// node juez/jugar.cjs: juega con el ratón, como una persona
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const caps = path.join(__dirname, '../capturas');
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const err = []; p.on('pageerror', e => err.push(e.message)); p.on('console', m => m.type() === 'error' && err.push(m.text()));
  p.on('dialog', d => d.accept());
  await p.goto('file://' + path.join(__dirname, '../salida/alquimia-reactiva.html'));
  const c = async l => { const r = await l.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const lista = n => p.locator(`#lista .ficha[data-n="${n}"]`), mesa = n => p.locator(`#mesa .ficha[data-n="${n}"]`).last();
  const lleva = async (l, [x, y]) => { await l.scrollIntoViewIfNeeded(); const [a, d] = await c(l); await p.mouse.move(a, d); await p.mouse.down(); await p.mouse.move(a - 15, d, { steps: 3 }); await p.mouse.move(x, y, { steps: 12 }); await p.mouse.up(); await p.waitForTimeout(150); };
  const mezcla = async (x, y) => { await p.click('#bLimpiar'); await lleva(lista(x), [400, 400]); await lleva(lista(y), await c(mesa(x)));
    console.log(`${x} + ${y} → mesa:`, await p.locator('#mesa .ficha').allTextContents(), '|', (await p.textContent('#aviso strong')), '|', await p.textContent('#cuenta')); };
  await mezcla('Developer', 'Micrófono'); await mezcla('Código', 'Café'); await mezcla('Developer', 'IA'); await mezcla('IA', 'IA'); await mezcla('Código', 'Código'); await mezcla('Proyecto', 'Developer'); await mezcla('Equipo', 'Podcast'); await mezcla('Comunidad', 'Developer');
  await p.screenshot({ path: caps + '/malandriner.png' });
  await mezcla('Micrófono', 'Código'); await p.screenshot({ path: caps + '/sin-reaccion.png' });
  await p.click('#bLimpiar'); for (const [x, y] of [[150, 200], [350, 300], [550, 450], [250, 600]]) await lleva(lista('Café'), [x, y]); console.log('cuatro cafés en la mesa:', await p.locator('#mesa .ficha').count());
  await lleva(mesa('Café'), [160, 210]); console.log('café sobre café en la mesa:', await p.locator('#mesa .ficha').allTextContents());
  await p.click('#bPista'); console.log('pista:', await p.textContent('#aviso p')); await p.click('#bPista'); console.log('pista 2:', await p.textContent('#aviso p'));
  await p.fill('#buscar', 'pro'); console.log('buscar «pro»:', await p.locator('#lista .ficha').allTextContents()); await p.fill('#buscar', '');
  await p.click('#bRecetas'); await p.waitForTimeout(200); await p.screenshot({ path: caps + '/recetario.png' }); await p.click('#bCerrar');
  await p.reload(); console.log('tras recargar:', await p.textContent('#cuenta'), 'fichas en la mesa', await p.locator('#mesa .ficha').count());
  console.log('errores', err); await b.close();
})();
