// node juez/alcanzables.js salida/web_reactiva_craft.html — cuántos elementos se pueden descubrir de verdad jugando
// desde los cuatro básicos, con la misma regla que el juego (RECIPES['A+B'] o RECIPES['B+A']).
const src = require('fs').readFileSync(process.argv[2], 'utf8');
const js = src.slice(src.indexOf('const INITIAL_ELEMENTS'), src.indexOf('let unlockedElements'));
const { INITIAL_ELEMENTS, RECIPES } = eval(js + ';({INITIAL_ELEMENTS,RECIPES})');
const todos = new Set([...INITIAL_ELEMENTS.map(e => e.name), ...Object.values(RECIPES).map(r => r.name)]);
const have = new Set(INITIAL_ELEMENTS.map(e => e.name));
const receta = (a, b) => RECIPES[`${a}+${b}`] || RECIPES[`${b}+${a}`];
let ch = true;
while (ch) {
  ch = false;
  for (const a of have) for (const b of have) {
    if (a === b) continue; // el juego compara con otra ficha del tablero; dos iguales no tienen receta (no hay claves A+A)
    const r = receta(a, b);
    if (r && !have.has(r.name)) { have.add(r.name); ch = true; }
  }
}
const ingredientes = new Set(Object.keys(RECIPES).flatMap(k => k.split('+')));
console.log({
  elementos: todos.size, iniciales: INITIAL_ELEMENTS.length, recetas: Object.keys(RECIPES).length,
  alcanzables: have.size, no_alcanzables: [...todos].filter(n => !have.has(n)),
  ingredientes_inexistentes: [...ingredientes].filter(n => !todos.has(n)),
  pares_posibles_entre_alcanzables: have.size * (have.size + 1) / 2,
});
