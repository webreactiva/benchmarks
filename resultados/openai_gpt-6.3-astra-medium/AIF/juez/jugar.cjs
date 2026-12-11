// NODE_PATH=<con playwright> node jugar.cjs <carpeta AIF>: arrastra de la lista al tablero y ficha sobre ficha, pistas, búsqueda, guardado y recetas alcanzables
const { chromium } = require('playwright'), path = require('path'), d = path.resolve(process.argv[2]);
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 800 } }), err = [];
  p.on('pageerror', e => err.push(e.message)); p.on('console', m => m.type() === 'error' && err.push(m.text()));
  await p.goto('file://' + d + '/salida/index.html'); await p.waitForTimeout(800);
  const centro = async l => { const r = await l.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const arrastra = async (o, x, y) => { const [a, c] = await centro(o); await p.mouse.move(a, c); await p.mouse.down(); await p.mouse.move((a + x) / 2, (c + y) / 2, { steps: 5 }); await p.mouse.move(x, y, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(250); };
  const lista = t => p.locator('#items .tile').filter({ has: p.locator(`span:text-is("${t}")`) }), mesa = () => p.locator('#board .piece');
  const estado = async () => `${(await p.textContent('#count')).trim()} · mesa: ${(await mesa().allTextContents()).join(', ')} · aviso: ${await p.textContent('#notice')}`;
  for (const [x, y] of [[150, 200], [400, 200], [650, 200]]) await arrastra(lista('Código'), x, y);
  console.log('tres copias del mismo elemento:', await estado());
  await arrastra(mesa().nth(0), 400, 200); console.log('ficha sobre ficha Código+Código:', await estado());
  await p.click('#clean');
  for (const [a, c] of [['Código', 'Micrófono'], ['Idea', 'Idea'], ['Código', 'Café'], ['Developer', 'Micrófono'], ['Daniel Primo', 'Podcast'], ['Web Reactiva', 'Entrevista'], ['Web Reactiva', 'Cafeína'], ['Developer', 'IA'], ['Web Reactiva', 'IA'], ['Bug', 'Micrófono']]) {
    if (!await lista(a).count() || !await lista(c).count()) { console.log(a, '+', c, ': falta un elemento'); continue; }
    await arrastra(lista(a), 400, 350); await arrastra(lista(c), 400, 350); console.log(a, '+', c, '→', await estado());
    if ((await mesa().count()) < 2) await p.click('#clean');
  }
  for (const [i, t] of ['Código', 'Podcast', 'IA', 'Web Reactiva', 'Café', 'Daniel Primo'].entries()) await arrastra(lista(t), 160 + 250 * (i % 3), 230 + 150 * (i / 3 | 0));
  await p.click('#hint'); await p.waitForTimeout(400); console.log('pista:', await p.textContent('#notice')); await p.screenshot({ path: d + '/capturas/jugando.png' });
  await p.fill('#query', 'pod'); console.log('busca «pod»:', await p.locator('#items .tile').allTextContents());
  await p.reload(); await p.waitForTimeout(500); console.log('tras recargar:', await estado());
  console.log(await p.evaluate(() => { const v = new Set([0, 1, 2, 3]); let n; do { n = v.size; for (const [k, r] of recipes) if (k.split('-').every(i => v.has(+i))) v.add(r); } while (v.size > n); const t = names.length; return { elementos: t, alcanzables: v.size, recetas: recipes.size, parejas: t * (t + 1) / 2, nombres: names.join(', ') }; }));
  console.log('errores', err); await b.close();
})();
