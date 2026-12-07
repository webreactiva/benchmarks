# AIF · ollama/gemma4:31b · 7/10

**Tapiz mínimo que funciona**

## Validación

`validar.mjs`: abre sin errores. Con Playwright (`juez/jugar.mjs`) se juega arrastrando fichas en el lienzo, con solo las dos de cada mezcla: HTML + CSS → Diseño Web, JavaScript + Lógica → Algoritmo, HTML + JavaScript → Interactividad y Diseño Web + Interactividad → Frontend. HTML + Lógica y HTML + HTML no dan nada. Al recargar, el panel vuelve a los cuatro iniciales. `juez/alcanzables.js`: 27 elementos, 23 recetas, los 27 alcanzables desde los 4 iniciales.

Rúbrica: abre 1, tapiz 2, se puede jugar 3, Web Reactiva 1, progresión 0, acabado 0 = 7.

## Lo que está bien

- La mecánica es la de Infinite Craft: lienzo libre, fichas que se sacan sin límite y se combinan arrastrando.
- Las combinaciones funcionan y todo el árbol se alcanza desde los iniciales.

## Lo que falta o está mal

- Muy corto: 27 elementos y 23 recetas; de 378 pares posibles, 23 dan algo.
- Contenido de desarrollo web genérico (React, Redux, Tailwind, SaaS, Startup): ni el podcast ni la IA.
- Las mezclas sin receta no responden: ni mensaje ni resultado.
- No guarda, no busca, no da pistas. Las fichas nuevas salen todas en la misma esquina, una encima de otra.

## Rarezas de la sesión

- Dos peticiones y 16 400 tokens: escribió el fichero de una vez y contestó, sin abrirlo ni buscar qué es Web Reactiva.
- La respuesta presume de «persistencia de desbloqueos» que no existe: al recargar se pierde todo.
