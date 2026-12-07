# ollama/gemma4:31b

Agente: OpenCode. Fechas: 2026-12-07 a 2026-12-07.

**Nota media: 0,0 / 10** (1 de 5 prompts juzgados). Total: 5 peticiones y 114,1 k tokens.

Pendientes: A3D, AIF, SEC, CCA.

| Prompt | Tipo | Peticiones | Tokens | Nota | Veredicto | Juicio | En vivo |
|---|---|---:|---:|---:|---|---|---|
| [TCI](TCI/juicio.md) | clasificación | 5 | 114,1 k | 0 | palabras clave, no sirve | Tipo 84,3 %, superficie 53,3 % y F1 de áreas 0,409 frente a jev (10 idénticas): no llega a ningún umbral de calidad. Leyó las 35 primeras incidencias y clasificó las 300 con un script de palabras clave en 8 s, 5 peticiones y 114 000 tokens (≈ 0,02 $), pero la eficiencia no puntúa porque la clasificación no sirve (tipo < 90 % y áreas < 0,50). | – |

Tokens: suma de todas las peticiones de la sesión (entrada, salida, razonamiento y caché). «En vivo» abre el HTML tal cual lo dejó el modelo, abierto con htmlpreview.github.io.

## Rarezas

**TCI**

- No leyó las incidencias: miró las 35 primeras líneas dos veces y escribió un clasificador por palabras clave («feature» → enhancement, «cli» o «tui» → CLI, «web» → codex-web…).
- Primero intentó el script en la herramienta de código de OpenCode, que no deja usar fs; lo repitió con un heredoc en el shell.
- Dejó su script classify.js en la carpeta junto a la clasificación.
- En la respuesta explica sus reglas de palabras clave como «criterios utilizados», con un $\rightarrow$ de LaTeX sin interpretar.
