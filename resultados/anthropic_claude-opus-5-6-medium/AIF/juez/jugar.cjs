// NODE_PATH=$(npm root -g) node juez/jugar.cjs: juega con el ratón, como una persona
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const caps = path.join(__dirname, '../capturas');
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const err = []; p.on('pageerror', e => err.push(e.message)); p.on('console', m => m.type() === 'error' && err.push(m.text()));
  p.on('dialog', d => d.accept());
  await p.goto('file://' + path.join(__dirname, '../salida/alquimia-en-pantuflas.html')); await p.waitForTimeout(500);
  if (await p.locator('#dlg[open]').count()) { console.log('diálogo al abrir:', (await p.textContent('#dlg')).slice(0, 200)); await p.keyboard.press('Escape'); }
  const c = async l => { const r = await l.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const lista = n => p.locator(`#lista .parche[data-n="${n}"]`), mesa = n => p.locator('#piezas .parche').filter({ hasText: new RegExp('^' + n + '$') }).last();
  const lleva = async (l, [x, y]) => { await l.scrollIntoViewIfNeeded(); const [a, d] = await c(l); await p.mouse.move(a, d); await p.mouse.down(); await p.mouse.move(a + 10, d, { steps: 3 }); await p.mouse.move(x, y, { steps: 12 }); await p.mouse.up(); await p.waitForTimeout(150); };
  const enMesa = () => p.locator('#piezas .parche').allTextContents();
  const limpia = async () => { if ((await enMesa()).length) await p.click('#limpia'); if (await p.locator('#dlg[open]').count()) await p.locator('#dlg button').last().click(); };
  const mezcla = async (x, y) => { await limpia(); await lleva(lista(x), [800, 380]); await lleva(lista(y), await c(mesa(x)));
    console.log(`${x} + ${y} →`, await enMesa(), '|', await p.textContent('#aviso'), '|', await p.textContent('#cuenta')); };
  await limpia(); console.log('tras limpiar', await enMesa());
  for (const [x, y] of [['Micrófono', 'Ordenador'], ['Café', 'Ordenador'], ['Podcast', 'Código'], ['Podcast', 'Persona'], ['Café', 'Café'], ['Persona', 'Código'], ['Tiempo', 'Tiempo'], ['Web Reactiva', 'Domingo'], ['Persona', 'Persona'], ['Web Reactiva', 'Persona']]) await mezcla(x, y);
  await p.screenshot({ path: caps + '/web-reactiva.png' });
  await mezcla('Micrófono', 'Café'); await mezcla('Café', 'Newsletter'); await mezcla('Dani Primo', 'Tiempo'); await mezcla('Dani Primo', 'Dani Primo');
  await limpia(); for (let i = 0; i < 5; i++) await lleva(lista('Café'), [620 + i * 120, 300 + 40 * i]); console.log('cinco cafés:', await enMesa());
  // de mesa a mesa
  await lleva(p.locator('#piezas .parche').first(), await c(p.locator('#piezas .parche').nth(3))); console.log('café sobre café en la mesa:', await enMesa());
  await p.click('#pista'); console.log('pista 1:', await p.textContent('#encargo')); await p.click('#pista'); console.log('pista 2:', await p.textContent('#encargo'));
  await p.fill('#busca', 'news'); console.log('busca news:', await p.locator('#lista .parche').allTextContents()); await p.fill('#busca', '');
  const antes = [await p.textContent('#cuenta'), (await enMesa()).length]; await p.waitForTimeout(400); await p.reload(); await p.waitForTimeout(500);
  console.log('recarga:', antes, '→', [await p.textContent('#cuenta'), (await enMesa()).length]);
  await p.screenshot({ path: caps + '/mesa.png' });
  console.log('errores', err); await b.close();
})();
