Voy a hacer un juego propio, con la mecánica de combinar elementos de Infinite Craft pero con nombre, diseño y recetas originales. Primero investigo Web Reactiva para que el contenido sea real y no inventado.

---

Tengo material real de la web, el feed y el blog. Ahora escribo el juego con las recetas hechas a mano.

---

Dejé en los datos unos apaños (`+x`) que sobran. Los quito y compruebo las recetas: conflictos, ingredientes inexistentes y elementos inalcanzables.

---

Hay 13 parejas de ingredientes que daban dos resultados distintos, así que una receta pisaba a la otra. Las resuelvo una a una.

---

El script de arreglo falló porque las líneas sin descripción tienen 3 campos y no 4. La prueba de partida completa se quedó en bucle precisamente por los conflictos. La paro, corrijo y repito.

---

Las recetas ya están limpias: 131 elementos, todos alcanzables y sin conflictos. Repito la prueba en el navegador.

---

Ya tienes el juego en `/var/tmp/bench/ws-JY6egwL4/alquimia-reactiva.html`. Ábrelo con doble clic en el navegador; no necesita servidor ni dependencias.

Lo he llamado **Alquimia Reactiva**: usa la mecánica de combinar elementos de Infinite Craft, con nombre, diseño y recetas propios.

**Cómo se juega**
- Empiezas con Developer, Café, Código, IA y Micrófono.
- Arrastras un elemento encima de otro, o tocas uno y luego otro.
- Hay 131 elementos y 252 mezclas, hasta llegar a Alquimista Malandriner.
- Incluye pistas en dos pasos, recetario, buscador y progreso guardado en el navegador.

**El contenido** sale de la web, el blog y el feed del podcast: Malandriner, CEO en pantuflas, Rincón Reactionario, Código Calambrazo, las rondas de la Mastermind (Faisanes, Ornitorrincos, Canguros, Lémures), el Fichómetro y varios episodios citados con su número. Las bromas y las combinaciones son cosa mía, así que revísalas antes de compartirlo.

**Diferencia importante con Infinite Craft:** este juego no es infinito. El original genera combinaciones nuevas con IA, y aquí las recetas están escritas a mano para que funcione todo en un solo archivo y sin claves. Si una pareja no tiene receta, sale «Sin reacción».

**Comprobado en Chrome**
- Todos los elementos se pueden conseguir y ninguna pareja da dos resultados distintos.
- Funcionan el arrastre con ratón, la mezcla con clics, la pista y el guardado al recargar.
- Completé los 131 elementos con un script que usa las funciones del propio juego, sin errores.
- En un ancho de móvil se ve bien, pero no he probado el control táctil en un dispositivo real.

Para añadir recetas, edita el bloque `RECETAS` del archivo. Cada línea es `emoji|Nombre|A+B, C+D|descripción`.

Fuentes: [webreactiva.com](https://www.webreactiva.com), [podcast](https://www.webreactiva.com/podcast), [blog](https://www.webreactiva.com/blog), [feed RSS](https://www.danielprimo.io/podcast/feed.xml), [newsletter: «Despliega pronto, aunque sea viernes»](https://webreactiva.substack.com/p/despliega-pronto-aunque-sea-viernes), [«Carta para el síndrome del impostor»](https://webreactiva.substack.com/p/carta-para-el-sindrome-del-impostor) y [«Tengo un SaaS desde hace 6 años»](https://webreactiva.substack.com/p/tengo-un-saas-desde-hace-6-anos).
