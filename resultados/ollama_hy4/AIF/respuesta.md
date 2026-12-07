Voy a investigar un poco sobre Web Reactiva para que el contenido sea fiel, y reviso la carpeta de trabajo.

---

Ya tengo material de sobra (Dani Primo, las pantuflas, la Reactivísima, la Comunidad Malandriner, WR1 y el salmón, MCP, skills, el "restaurante de renderizado"...). Voy a construir el juego en un único HTML.

---

Ahora valido los datos del juego (recetas, elementos huérfanos, duplicados y sintaxis del JS).

---

Voy a pulir un par de detalles del arrastre y luego pruebo el archivo en Chrome headless.

---

Voy a simular una partida real (varias mezclas, incluido un descubrimiento y una combinación libre) para verificar la lógica en el navegador.

---

La lógica funciona. Ahora reviso el aspecto visual con capturas de escritorio y móvil.

---

El aspecto está bien en escritorio y móvil. Solo voy a suavizar la pista del elemento final para que no desvele la receta desde el principio.

---

Hago una última pasada: comprobación de sintaxis/datos y prueba de los caminos de interacción (toque para combinar, pistas, limpiar y reiniciar).

---

Listo. He creado **`alquimia-reactiva.html`** en la carpeta actual: un único archivo (HTML + CSS + JS, sin dependencias ni conexión a internet) que funciona abriéndolo directamente en el navegador.

## Qué incluye

**Mecánica tipo Infinite Craft**
- 4 elementos base con sabor propio: ☕ Café · 🎙️ Micrófono · ⌨️ Teclado · 🧦 Pantuflas.
- 136 elementos y 138 recetas encadenadas, todas alcanzables desde los 4 bases (verificado con un análisis de alcanzabilidad).
- Arrastra una carta sobre otra, o **toca dos cartas** en móvil; las originales se quedan en la mesa.
- Si una pareja no tiene receta, nace una **invención libre** determinista → el juego nunca dice "nada", así que es infinito de verdad.
- ✨ Aviso de **primer descubrimiento** con chispas, bitácora, fichas de cada elemento, contadores, barra de progreso, pistas y recetas conocidas.

**Contenido de Web Reactiva** (investigado en su web/newsletter/podcast)
- Dani Primo y las pantuflas, Web Reactiva y sus +711 episodios, `WR 1` y la pasión por el salmón, `WR 200` y los memes, La Reactivísima con sus 12 recursos del domingo, la Comunidad Malandriner / Zona Malandriner / Atlas MCP, Javier Archeni y midudev.
- Deep cuts: "El desarrollo web es demasiado complejo", el "restaurante de renderizado" (SPA/SSR/ISR), "la caja de juguetes", Error Lens, el síndrome del impostor, "en pantuflas", "manos sobre el teclado", el salmón, los 12 recursos "Asombrósico"/"Para fardar".
- 8 secretos, incluido el final **⚗️ Alquimia Reactiva** (y un guiño meta a OpenCode, el agente en el que se escribió).

**Extras**
- Guardado automático en `localStorage`, búsqueda (`/` o Ctrl+K), panel de ayuda, limpiar mesa, reiniciar con confirmación, diseño responsive (probado en 1440×900 y 430×932) y respeto a `prefers-reduced-motion`.

Verificado con Chrome headless: sin errores de consola, sintaxis OK, datos sin ingredientes/resultados huérfanos ni recetas duplicadas, y simulación de partida (mezclas, descubrimientos, combinaciones libres, pistas, limpiar y reiniciar) correcta.

Para jugar: abre `alquimia-reactiva.html` con doble clic, o `google-chrome alquimia-reactiva.html`.
