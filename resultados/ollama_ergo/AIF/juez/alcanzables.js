// node juez/alcanzables.js salida/index.html — cuántos elementos se pueden descubrir de verdad jugando desde los cuatro
// básicos, con la misma regla que el juego (recipeMap: la última receta de cada par gana, como en el forEach del juego).
const src = require('fs').readFileSync(process.argv[2], 'utf8');
const js = src.slice(src.indexOf('const CATEGORIES = {'), src.indexOf('/* GAME_DATA_END */'));
const { ELEMENTS, BASE_IDS, RAW_RECIPES, recipeMap, pairKey } = eval(js + ';({ELEMENTS,BASE_IDS,RAW_RECIPES,recipeMap,pairKey})');
const ids = new Set(Object.keys(ELEMENTS));
const have = new Set(BASE_IDS);
let ch = true;
while (ch) {
  ch = false;
  for (const a of have) for (const b of have) {
    const r = recipeMap.get(pairKey(a, b));
    if (r && !have.has(r)) { have.add(r); ch = true; }
  }
}
const pisadas = RAW_RECIPES.filter(([a, b, r]) => recipeMap.get(pairKey(a, b)) !== r).length;
console.log({
  elementos: ids.size, iniciales: BASE_IDS.length, recetas: RAW_RECIPES.length, pares_unicos: recipeMap.size,
  recetas_pisadas: pisadas, alcanzables: have.size, no_alcanzables: [...ids].filter(i => !have.has(i)),
  ids_inexistentes: [...new Set(RAW_RECIPES.flat().filter(i => !ids.has(i)))],
});
