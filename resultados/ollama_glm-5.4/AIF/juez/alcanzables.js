// node juez/alcanzables.js salida/alquimia-reactiva.html — cuántos elementos se pueden descubrir de verdad jugando
// desde los seis básicos, con la misma regla que el juego (RECIPE_MAP: la última receta de cada par gana, como en new Map).
const src = require('fs').readFileSync(process.argv[2], 'utf8');
const js = src.slice(src.indexOf("const BASE = ["), src.indexOf('const FAIL_MESSAGES'));
const { BASE, E, RECIPES } = eval(js + ';({BASE,E,RECIPES})');
const key = (a, b) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`);
const map = new Map(RECIPES.map(([a, b, r]) => [key(a, b), r]));
const ids = new Set(Object.keys(E));
const have = new Set(BASE);
let ch = true;
while (ch) {
  ch = false;
  for (const a of have) for (const b of have) {
    const r = map.get(key(a, b));
    if (r && !have.has(r)) { have.add(r); ch = true; }
  }
}
const pisadas = RECIPES.filter(([a, b, r]) => map.get(key(a, b)) !== r).length;
console.log({
  elementos: ids.size, iniciales: BASE.length, recetas: RECIPES.length, pares_unicos: map.size, recetas_pisadas: pisadas,
  alcanzables: have.size, no_alcanzables: [...ids].filter(i => !have.has(i)),
  nombres_inexistentes: [...new Set(RECIPES.flat().filter(i => !ids.has(i)))],
});
