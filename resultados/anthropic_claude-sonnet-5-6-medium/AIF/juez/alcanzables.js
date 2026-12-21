// node juez/alcanzables.js: elementos alcanzables desde los iniciales, con los datos y el parser del propio juego
const h = require('fs').readFileSync(require('path').join(__dirname, '../salida/alquimia-reactiva.html'), 'utf8');
const src = h.match(/<script id="datos">([\s\S]*?)<\/script>/)[1] + h.match(/<script id="motor">([\s\S]*?)<\/script>/)[1];
const { base, E, M, clave } = new Function(src + ';return {base:INICIALES.map(s=>s.split("|")[1]),E:ELEMENTOS,M:MEZCLAS,clave}')();
const have = new Set(base); let ch = true, escritas = 0; for (const e of E.values()) escritas += e.r.length;
while (ch) { ch = false; for (const a of [...have]) for (const b of [...have]) { const r = M.get(clave(a, b)); if (r && !have.has(r)) { have.add(r); ch = true; } } }
const n = E.size;
console.log({ elementos: n, recetas_escritas: escritas, parejas_con_receta: M.size, parejas_posibles: n * (n + 1) / 2, alcanzables: have.size, no: [...E.keys()].filter(x => !have.has(x)) });
