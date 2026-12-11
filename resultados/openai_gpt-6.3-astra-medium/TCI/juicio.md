# TCI · gpt-6.3-astra · 9/10

**Igual de bueno, algo más barato**

## Validación

`python3 scripts/tci/puntuar.py` contra la clasificación de jev-1.14.0 (`juez/puntuacion.json`).

| | |
|---|---:|
| Tipo | 96,7 % |
| Superficie | 88,7 % |
| Áreas, F1 global / medio por área | 0,690 / 0,645 |
| Idénticas a jev | 79 de 300 |
| Tiempo · peticiones · tokens | 105 s · 13 · 328 k |
| Coste estimado | ≈ 0,42 $ |

Rúbrica: calidad 6/6 (tipo 1, superficie 2, áreas 3) y eficiencia 3/4 (tokens 2, tiempo 1, peticiones 0).

## Lo que está bien
- Las 300 incidencias, sin duplicados ni etiquetas inventadas, y lo comprueba con un script antes de cerrar.
- Misma calidad que gpt-6.2-astra (medium) con un 31 % menos de tokens (328 k frente a 477 k).

## Lo que falta o está mal
- Pasa de 10 peticiones (13), el único punto que pierde.
- Áreas más flojas, casi siempre por no marcarlas: computer-use 0,28 (21 sin marcar), tool-calls 0,44 (36), context 0,44, config 0,47 (34) y app-server 0,53 (47).
- 16 incidencias que jev da como codex-web las pone en app.

## Rarezas de la sesión
- Clasifica casi todo por el título: solo abre un extracto (250-550 caracteres) de 118 de las 300; del resto mira el título, a veces el arranque del texto, y busca palabras sueltas (Windows, CLI, extension…).
- Anota cada incidencia en un código de pocas letras (Awsb = app, windows-os, sandbox, browser) en una tabla de 30 × 10 y la expande a JSONL con un script; corrige once a mano antes de escribir: 2634 tokens de salida.
- Comprueba el fichero al acabar: ids, duplicados y etiquetas válidas.
- Avisa de que a las incidencias retiradas les pone «bug, app, sin áreas» de relleno y de que Android va como app.
- Tropieza dos veces con las herramientas (avisos de caché de python3 en el sandbox y un salto de línea mal escapado en node) y sigue con node.
