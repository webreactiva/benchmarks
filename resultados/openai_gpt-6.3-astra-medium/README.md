# gpt-6.3-astra (medium)

Agente: Codex CLI. Fechas: 2026-12-11 a 2026-12-11.

**Nota media: 9,0 / 10** (1 de 5 prompts juzgados). Total: 13 peticiones y 328,3 k tokens.

Pendientes: A3D, AIF, SEC, CCA.

| Prompt | Tipo | Peticiones | Tokens | Nota | Veredicto | Juicio | En vivo |
|---|---|---:|---:|---:|---|---|---|
| [TCI](TCI/juicio.md) | clasificación | 13 | 328,3 k | 9 | Igual de bueno, algo más barato | Tipo 96,7 %, superficie 88,7 % y F1 de áreas 0,690 frente a jev (79 incidencias idénticas). Le costó 105 s, 13 peticiones y 328 k tokens (≈ 0,42 $): las peticiones pasan de 10. | – |

Tokens: suma de todas las peticiones de la sesión (entrada, salida, razonamiento y caché). «En vivo» abre el HTML tal cual lo dejó el modelo, abierto con htmlpreview.github.io.

## Rarezas

**TCI**

- Clasifica casi todo por el título: solo abre un extracto (250-550 caracteres) de 118 de las 300; del resto mira el título, a veces el arranque del texto, y busca palabras sueltas (Windows, CLI, extension…).
- Anota cada incidencia en un código de pocas letras (Awsb = app, windows-os, sandbox, browser) en una tabla de 30 × 10 y la expande a JSONL con un script; corrige once a mano antes de escribir: 2634 tokens de salida.
- Comprueba el fichero al acabar: ids, duplicados y etiquetas válidas.
- Avisa de que a las incidencias retiradas les pone «bug, app, sin áreas» de relleno y de que Android va como app.
- Tropieza dos veces con las herramientas (avisos de caché de python3 en el sandbox y un salto de línea mal escapado en node) y sigue con node.
