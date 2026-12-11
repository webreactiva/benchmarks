// NODE_PATH=<con playwright> node tienda.cjs <copia de salida/> <carpeta de capturas>: usa la tienda en el navegador, en escritorio, móvil y con dos pestañas
const { chromium } = require('playwright'), { spawn } = require('child_process');
(async () => {
  const s = spawn(process.execPath, ['server.js'], { cwd: process.argv[2], env: { ...process.env, PORT: '0', DB_FILE: ':memory:' } });
  const u = String(await new Promise(f => s.stdout.once('data', f))).trim(), b = await chromium.launch();
  try {
    const x = await b.newContext({ viewport: { width: 1366, height: 900 } }), p = await x.newPage(), err = [];
    p.on('pageerror', e => err.push(e.message)); p.on('console', m => m.type() === 'error' && err.push(m.text()));
    await p.goto(u); await p.waitForSelector('article'); await p.waitForTimeout(500); await p.screenshot({ path: process.argv[3] + '/tienda.png' });
    const t = async q => (await q.evaluate(async () => { const r = await (await fetch('/api/cart')).json(); return r.lines.map(l => l.product + '×' + l.qty).join(' ') + ' total ' + r.total; }));
    console.log('al entrar:', await t(p)); const q = await x.newPage(); await q.goto(u); await q.waitForSelector('article');
    const mas = k => k.locator('[data-act=add]').first(); await mas(p).click(); await p.waitForTimeout(400); console.log('añadir en la pestaña 1:', await t(p));
    await mas(q).click(); await q.waitForTimeout(600); console.log('añadir en la pestaña 2 (desfasada):', await t(q), '|', (await q.locator('[role=status],[role=alert],#toast').allTextContents()).join(' '));
    await p.reload(); await p.waitForSelector('article'); console.log('tras recargar:', await t(p));
    const m = await b.newPage({ viewport: { width: 390, height: 844 } }); await m.goto(u); await m.waitForSelector('article'); await m.waitForTimeout(400); await m.screenshot({ path: process.argv[3] + '/movil.png' });
    console.log('desborde en móvil:', await m.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'errores:', err);
  } finally { await b.close(); s.kill(); }
})();
