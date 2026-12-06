# TCI · ollama/ergo · 6/10

**Calidad completa, se pasa por poco**

## Validación

`python3 scripts/tci/puntuar.py` contra la clasificación de jev-1.14.0 (`juez/puntuacion.json`). Sin subagentes.

| | |
|---|---:|
| Tipo | 96,3 % |
| Superficie | 87,3 % |
| Áreas, F1 global / medio por área | 0,681 / 0,657 |
| Idénticas a jev | 82 de 300 |
| Tiempo · peticiones · tokens | 167 s · 20 · 2,2 M |
| Coste estimado (precio de OpenRouter) | ≈ 0,35 $ |

Rúbrica: calidad 6/6 (tipo 1, superficie 2, áreas 3) y eficiencia 0/4 (tokens o coste 0, tiempo 0, peticiones 0). Se queda cerca en dos: 0,35 $ frente al umbral de 0,30 $ y 167 s frente a 150 s.

Áreas más flojas: model-behavior 0,44 (8 sin marcar, 12 de más), computer-use 0,44 (17 sin marcar, 3 de más), config 0,49 (29 sin marcar, 18 de más), session 0,51 (6 sin marcar, 38 de más).

## Rarezas de la sesión

- Leyó el fichero de incidencias entero, en once lecturas por tramos, sin resumirlo; luego sacó la lista de títulos con Python.
- Escribió la clasificación a mano en tres ficheros de mapa en `/tmp` y los juntó con un script que comprobaba tipos, superficies y áreas válidas.
- Marca `session` de más: 38 incidencias con `session` que jev no tiene.
