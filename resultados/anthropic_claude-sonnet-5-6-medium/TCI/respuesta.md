Son 300 incidencias. Voy a leerlas en versión condensada (título y extracto del texto sin las cabeceras de plantilla) para clasificarlas por contenido, no por palabras clave.

---

Antes de asignar, reviso las que salieron sin cuerpo en mi extracto, por si el filtro se comió el contenido.

---

Las tres sin cuerpo (#191, #210, #261) sí vienen vacías en el original, así que las clasifico por el título. Ahora asigno las etiquetas una a una.

---

He clasificado las 300 incidencias en `clasificacion.jsonl`, una línea por incidencia con `id`, `tipo`, `superficie` y `areas`. De ellas, 279 llevan etiquetas y 21 quedan sin clasificar.

| Tipo | Nº | | Superficie | Nº |
|---|---|---|---|---|
| bug | 243 | | app | 172 |
| enhancement | 29 | | CLI | 83 |
| documentation | 7 | | extension | 11 |
| sin clasificar | 21 | | codex-web | 10 |
| | | | iOS | 3 |

En las áreas destacan `windows-os` (83), `sandbox` (54) y `session` (52); el gráfico de arriba muestra el reparto completo. 29 incidencias clasificadas no encajan en ninguna área de tu lista y tienen `areas: []`.

**Criterios que he aplicado y conviene que revises:**
- **Sin clasificar:** son incidencias retiradas, abiertas por error o sin contenido útil. Llevan `tipo` y `superficie` en `null`; si tu proceso exige siempre un valor, dímelo.
- **Superficie dudosa:** tu lista no incluye Android, ChatGPT web, dot ni la revisión de GitHub, así que en esos casos asigné la opción más cercana. Lo mismo cuando el texto no deja clara la superficie.
- **Lista para revisar:** `clasificacion_revisar.txt` recoge 55 incidencias marcadas como dudosas, con su superficie asignada y su título.

**Alcance de la revisión:** asigné las etiquetas a mano leyendo el título, los datos de versión y un extracto del texto (unos 500 caracteres), no cada incidencia completa. En las más largas puede faltar algún área secundaria.

He visto además posibles duplicados: seis incidencias seguidas con el mismo título sobre documentar cómo adjuntarse a tareas de Codex Desktop, y dos idénticas sobre `codex exec` repitiendo el mismo diff. Las he clasificado todas por separado.
