// node juez/alcanzables.cjs: elementos alcanzables y parejas que dan algo, con los datos y la función mezcla() del propio juego
const h = require('fs').readFileSync(require('path').join(__dirname, '../salida/alquimia-en-pantuflas.html'), 'utf8');
const ini = h.indexOf('const DATOS='), fin = h.indexOf('/* Sello alquímico');
const J = new Function(h.slice(ini, fin) + ';return {E,REC,INICIO,ENCARGOS,mezcla}')();
const N = Object.keys(J.E);
const alcanza = f => { const v = new Set(J.INICIO); let ronda = 0, antes; do { antes = v.size; ronda++; const l = [...v]; for (const a of l) for (const b of l) { const r = f(a, b); if (r) v.add(r); } } while (v.size > antes); return [v.size, ronda - 1, N.filter(n => !v.has(n))]; };
const soloRec = (a, b) => J.REC[[a, b].sort().join('+')];
let par = 0, da = 0, malas = [], dup = {}, choques = [];
N.forEach((a, i) => N.slice(i).forEach(b => { par++; if (J.mezcla(a, b)) da++; }));
for (const k in J.E) for (const r of J.E[k].rec) { if (r.length !== 2 || r.some(x => !J.E[x])) malas.push([k, r]); const c = [...r].sort().join('+'); if (dup[c] && dup[c] !== k) choques.push([c, dup[c], k]); dup[c] = k; }
console.log({ elementos: N.length, recetas: Object.keys(J.REC).length, soloConRecetas: alcanza(soloRec), conReglas: alcanza(J.mezcla).slice(0, 2), parejas: par, danAlgo: (100 * da / par).toFixed(1) + ' %', recetasRotas: malas, choques, encargos: J.ENCARGOS.length, urls: new Set(N.map(n => J.E[n].url)).size });
