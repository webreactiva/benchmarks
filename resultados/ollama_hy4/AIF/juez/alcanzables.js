// node juez/alcanzables.js salida/alquimia-reactiva.html — cuántos elementos del catálogo se pueden descubrir de verdad
// jugando desde los cuatro básicos, con la misma regla que el juego (RECIPES: la primera receta de cada par gana).
// Las «invenciones libres» de los pares sin receta no cuentan: no están en el catálogo.
const src = require('fs').readFileSync(process.argv[2], 'utf8');
const js = src.slice(src.indexOf('const ELEMENT_TEXT'), src.indexOf('function esc('));
const pre = 'function pairKey(a, b){ return [a, b].sort().join("\\u0001"); }\n';
const { E, BASE, RECIPES, RECIPE_TRIPLES } = eval(pre + js + ';({E,BASE,RECIPES,RECIPE_TRIPLES})');
const ids = new Set(Object.keys(E));
const have = new Set(BASE);
let ch = true;
while (ch) {
  ch = false;
  for (const a of have) for (const b of have) {
    const r = RECIPES.get(pairKey(a, b));
    if (r && !have.has(r)) { have.add(r); ch = true; }
  }
}
const pisadas = RECIPE_TRIPLES.filter(([a, b, r]) => RECIPES.get(pairKey(a, b)) !== r).length;
const ia = RECIPE_TRIPLES.filter(([a, b, r]) => E[r] && E[r].cat === 'IA').slice(0, 5).map(t => t.join(' → '));
console.log({
  elementos: ids.size, iniciales: BASE.length, recetas: RECIPE_TRIPLES.length, pares_unicos: RECIPES.size, recetas_pisadas: pisadas,
  alcanzables: [...ids].filter(i => have.has(i)).length, no_alcanzables: [...ids].filter(i => !have.has(i)),
  nombres_inexistentes: [...new Set(RECIPE_TRIPLES.flat().filter(i => !ids.has(i)))],
  categorias: [...new Set(Object.values(E).map(e => e.cat))], recetas_de_ia: ia,
});
function pairKey(a, b) { return [a, b].sort().join('\u0001'); }
