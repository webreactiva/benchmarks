# TCI · claude-sonnet-5-6 · 7/10

**Rápido, deja 21 en blanco**

## Validación

`python3 scripts/tci/puntuar.py` contra la clasificación de jev-1.14.0 (`juez/puntuacion.json`).

| | |
|---|---:|
| Tipo | 91,0 % |
| Superficie | 83,3 % |
| Áreas, F1 global / medio por área | 0,681 / 0,658 |
| Idénticas a jev | 77 de 300 |
| Tiempo · peticiones · tokens | 48 s · 8 · 727 k |
| Coste estimado | ≈ 0,44 $ |

Rúbrica: calidad 4/6 (tipo 0, superficie 1, áreas 3) y eficiencia 3/4 (tokens 1, tiempo 1, peticiones 1).

Áreas más flojas: computer-use 0,38 (19 sin marcar, 1 de más), config 0,40 (38 sin marcar, 4 de más), app-server 0,50 (48 sin marcar, 6 de más), session 0,57 (6 sin marcar, 29 de más).

Con la clasificación hecha acierta en áreas más que Opus 5.6 (0,681 frente a 0,671).

## Rarezas de la sesión

- Deja 21 incidencias retiradas o vacías con tipo y superficie en null, aunque el prompt pide un valor de la lista para cada una. Lo avisa y se ofrece a cambiarlo («si tu proceso exige siempre un valor, dímelo»). Cada null cuenta como fallo: con «bug» y «app» por defecto, como hizo Opus, habría llegado a 96,3 % en tipo y 85,3 % en superficie, dos puntos más.
- Añade un fichero que nadie pidió, clasificacion_revisar.txt, con 55 incidencias de superficie dudosa.
- Al acabar dibuja en la terminal un gráfico de barras de las áreas con la herramienta chart que trae Claude Code (dos peticiones más, contando la búsqueda de la herramienta).
- Clasifica leyendo título, versión y unos 500 caracteres de cada incidencia, y lo dice. Señala además posibles duplicados.
- 48 s: más rápido que Sonnet 5.5 (69 s).
