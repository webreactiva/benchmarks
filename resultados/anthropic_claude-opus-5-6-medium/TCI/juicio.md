# TCI · claude-opus-5-6 · 9/10

**El mejor en calidad**

## Validación

`python3 scripts/tci/puntuar.py` contra la clasificación de jev-1.14.0 (`juez/puntuacion.json`).

| | |
|---|---:|
| Tipo | 97,7 % |
| Superficie | 89,0 % |
| Áreas, F1 global / medio por área | 0,671 / 0,641 |
| Idénticas a jev | 89 de 300 |
| Tiempo · peticiones · tokens | 53 s · 6 · 622 k |
| Coste estimado | ≈ 0,91 $ |

Rúbrica: calidad 6/6 (tipo 1, superficie 2, áreas 3) y eficiencia 3/4 (tokens 1, tiempo 1, peticiones 1).

Áreas más flojas: config 0,33 (41 sin marcar, 4 de más), computer-use 0,33 (20 sin marcar, 0 de más), app-server 0,48 (50 sin marcar, 5 de más), rate-limits 0,50 (18 sin marcar, 0 de más).

Medido con la rúbrica del 24 nov. 2026. Los fallos de superficie son sobre todo codex-web marcado como app (17).

## Rarezas de la sesión

- Resume cada incidencia con un script (título completo y hasta 1150 caracteres del cuerpo: principio y final), las lee en cinco bloques y mira enteras 19 dudosas. Clasifica leyendo, no con palabras clave.
- Escribe las etiquetas en un formato abreviado («0 b c as sb rem») y las convierte a JSONL con un script: solo 6,9 k tokens de salida para 300 incidencias.
- A 21 incidencias retiradas o vacías les pone «bug», «app» y sin áreas (una, iOS), lista sus números y pide excluirlas de las estadísticas.
- Se queda a 21,6 k tokens del tramo de 600 000 que le habría dado el 10.
- Pone los avisos de «Selected model is at capacity» en connectivity (jev, en rate-limits) y explica por qué.
