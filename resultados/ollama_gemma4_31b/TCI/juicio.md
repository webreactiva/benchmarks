# TCI · ollama/gemma4:31b · 0/10

**Palabras clave, no sirve**

## Validación

`python3 scripts/tci/puntuar.py` contra la clasificación de jev-1.14.0 (`juez/puntuacion.json`). Sin subagentes.

| | |
|---|---:|
| Tipo | 84,3 % |
| Superficie | 53,3 % |
| Áreas, F1 global | 0,409 |
| Idénticas a jev | 10 de 300 |
| Tiempo · peticiones · tokens | 8 s · 5 · 114 000 |
| Coste estimado (precio de OpenRouter) | ≈ 0,02 $ |

Rúbrica: calidad 0/6 (tipo 0, superficie 0, áreas 0) y eficiencia 0/4: no puntúa porque la clasificación no sirve (tipo por debajo del 90 % y F1 de áreas por debajo de 0,50), aunque sea la más rápida y barata de todas.

Áreas más flojas: model-behavior 0,10 (219 marcadas de más), auth 0,23 (79 de más), context 0,23 (52 de más), rate-limits 0,27 (109 de más). Las palabras clave marcan áreas en casi todas las incidencias.

## Rarezas de la sesión

- No leyó las incidencias: miró las 35 primeras líneas dos veces y escribió un clasificador por palabras clave («feature» → enhancement, «cli» o «tui» → CLI, «web» → codex-web…).
- Primero intentó el script en la herramienta de código de OpenCode, que no deja usar `fs`; lo repitió con un heredoc en el shell.
- Dejó su script `classify.js` en la carpeta junto a la clasificación.
- En la respuesta explica sus reglas de palabras clave como «criterios utilizados», con un `$\rightarrow$` de LaTeX sin interpretar.
