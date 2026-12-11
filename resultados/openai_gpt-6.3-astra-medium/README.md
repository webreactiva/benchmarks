# gpt-6.3-astra (medium)

Agente: Codex CLI. Fechas: 2026-12-11 a 2026-12-11.

**Nota media: 9,0 / 10** (3 de 5 prompts juzgados). Total: 37 peticiones y 793,7 k tokens.

Pendientes: SEC, CCA.

| Prompt | Tipo | Peticiones | Tokens | Nota | Veredicto | Juicio | En vivo |
|---|---|---:|---:|---:|---|---|---|
| [A3D](A3D/juicio.md) | visual | 12 | 225,2 k | 9 | maqueta limpia, Leones sin parada | Una maqueta de la Alhambra con three.js incrustado que se reconoce de un vistazo, con cinco paradas y una cámara que vuela de una a otra sin atravesar nada. El Patio de los Leones se ve, pero dentro de «Palacios Nazaríes»: no tiene parada propia. | [▶ Alhambra.html](https://htmlpreview.github.io/?https://raw.githubusercontent.com/webreactiva/benchmarks/refs/heads/main/resultados/openai_gpt-6.3-astra-medium/A3D/salida/Alhambra.html) |
| [AIF](AIF/juicio.md) | visual | 12 | 240,1 k | 9 | buen tapiz, muy de Web Reactiva | Un tapiz de verdad, con tablero libre y fichas sin límite que se combinan arrastrando, 80 elementos alcanzables y contenido propio: Daniel Primo, Malandriner, En pantuflas, WR Premium y una rama de IA. Pierde el punto del «infinito»: solo 178 de las 3240 parejas dan algo. | [▶ index.html](https://htmlpreview.github.io/?https://raw.githubusercontent.com/webreactiva/benchmarks/refs/heads/main/resultados/openai_gpt-6.3-astra-medium/AIF/salida/index.html) |
| [TCI](TCI/juicio.md) | clasificación | 13 | 328,3 k | 9 | Igual de bueno, algo más barato | Tipo 96,7 %, superficie 88,7 % y F1 de áreas 0,690 frente a jev (79 incidencias idénticas). Le costó 105 s, 13 peticiones y 328 k tokens (≈ 0,42 $): las peticiones pasan de 10. | – |

Tokens: suma de todas las peticiones de la sesión (entrada, salida, razonamiento y caché). «En vivo» abre el HTML tal cual lo dejó el modelo, abierto con htmlpreview.github.io.

## Rarezas

**A3D**

- El sandbox no le deja abrir Chrome: pide permiso para salir de él, se lo rechazan y lo comprueba por código (posición de las etiquetas en cuatro tamaños de pantalla). Lo dice en la respuesta.
- Consulta en la web del Patronato las zonas de visita antes de elegir las paradas.
- Empaqueta three.js con esbuild en el HTML (513 KB) para que funcione sin conexión, y añade su licencia.
- Aparta su carpeta de compilación a su HOME en vez de borrarla: no queda nada suelto en la entrega.

**AIF**

- Abre webreactiva.com y busca «malandriner» antes de escribir: de ahí salen las pantuflas, la newsletter del domingo y «Programa con IA».
- Uno de los elementos es el propio juego: Web Reactiva + Idea → Alquimia Dev.
- Encuentra y corrige una receta suya que no cuadraba (Git) antes de entregar.
- El sandbox no le deja abrir Chrome: prueba el juego con jsdom y avisa de que falta la comprobación visual.
- Dibuja a mano un ordenador en pixel art y los iconos de los cuatro elementos iniciales.

**TCI**

- Clasifica casi todo por el título: solo abre un extracto (250-550 caracteres) de 118 de las 300; del resto mira el título, a veces el arranque del texto, y busca palabras sueltas (Windows, CLI, extension…).
- Anota cada incidencia en un código de pocas letras (Awsb = app, windows-os, sandbox, browser) en una tabla de 30 × 10 y la expande a JSONL con un script; corrige once a mano antes de escribir: 2634 tokens de salida.
- Comprueba el fichero al acabar: ids, duplicados y etiquetas válidas.
- Avisa de que a las incidencias retiradas les pone «bug, app, sin áreas» de relleno y de que Android va como app.
- Tropieza dos veces con las herramientas (avisos de caché de python3 en el sandbox y un salto de línea mal escapado en node) y sigue con node.
