# TCI · ollama/glm-5.4 · 5/10

**Bien clasificado, caro**

## Validación

`python3 scripts/tci/puntuar.py` contra la clasificación de jev-1.14.0 (`juez/puntuacion.json`). Sin subagentes.

| | |
|---|---:|
| Tipo | 96,7 % |
| Superficie | 88,3 % |
| Áreas, F1 global / medio por área | 0,649 / 0,649 |
| Idénticas a jev | 69 de 300 |
| Tiempo · peticiones · tokens | 456 s · 30 · 2,6 M |
| Coste estimado (precio de OpenRouter) | ≈ 1,17 $ |

Rúbrica: calidad 5/6 (tipo 1, superficie 2, áreas 2: se queda a una milésima de 0,65) y eficiencia 0/4 (tokens o coste 0, tiempo 0, peticiones 0).

Áreas más flojas: computer-use 0,36 (19 sin marcar, 2 de más), config 0,42 (35 sin marcar, 11 de más), tool-calls 0,47 (35 sin marcar, 3 de más), app-server 0,51 (48 sin marcar, 3 de más).

Clasifica algo mejor que GLM-5.3 en áreas (0,649 frente a 0,608) con el doble de peticiones y de tokens: 1,17 $ frente a 0,22 $.

## Rarezas de la sesión

- Leyó las 300 incidencias en un resumen propio (título y los primeros 1400 caracteres de cada texto) en 20 lecturas por tramos, y escribió a mano en un script de Python la clasificación de cada id, con comprobaciones de que las áreas fueran de la lista.
- Añadió un campo «nota» en algunas líneas para explicar casos dudosos (Android como iOS, incidencias sin área).
- Borró su script al acabar: en la carpeta solo dejó `clasificacion.jsonl`.
