# AIF · ollama/hy4 · 10/10

**Tapiz completo y con Web Reactiva**

## Validación

`validar.mjs`: abre sin errores. Con Playwright (`juez/jugar.mjs`) se juega arrastrando, con la mesa limpia y solo las dos fichas: Café + Micrófono → Podcast, Micrófono + Pantuflas → Web Reactiva, Café + Teclado → Código, Podcast + Código → IA, IA + Código → Prompt, Teclado + Teclado → Terminal. Podcast + Teclado y Web Reactiva + Café, sin receta, dan una invención libre. La búsqueda encuentra, la pista propone una mezcla y tras recargar siguen los 10 elementos. `juez/alcanzables.js`: 136 elementos y 138 recetas, todos alcanzables desde los 4 iniciales.

Rúbrica: abre 1, tapiz 2, se puede jugar 3, Web Reactiva 2, progresión 1, acabado 1 = 10.

## Lo que está bien

- La mecánica de Infinite Craft entera: mesa libre, fichas sin límite, combinar arrastrando (o tocando dos en el móvil), y las originales se quedan en la mesa.
- Árbol grande y sin cabos sueltos: 136 elementos, todos alcanzables, sin recetas pisadas.
- Nunca dice «nada»: un par sin receta da una invención libre que se guarda y se puede buscar.
- Contenido de Web Reactiva investigado: el podcast, las pantuflas, La Reactivísima, la Comunidad Malandriner y una rama de IA («Programa con la IA sin alucinar»).
- Guarda, busca, da pistas, ficha de cada elemento, bitácora, progreso y secretos.

## Lo que falta o está mal

- El resultado de una mezcla aparece encima de las fichas que la forman y hay que apartarlo para seguir.

## Rarezas de la sesión

- Buscó en la web qué es Web Reactiva: la primera búsqueda la canceló el diálogo de permiso y las otras tres se completaron.
- Se comprobó con Chrome sin interfaz y con su propio análisis de alcanzabilidad.
- Entre los secretos hay un guiño a OpenCode, el agente con que se escribió.
- 30 peticiones y 2,6 M de tokens (2,4 M de caché) en 9 minutos.
