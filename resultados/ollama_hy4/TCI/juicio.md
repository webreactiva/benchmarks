# TCI · ollama/hy4 · 5/10

**Buena clasificación, gasto récord**

## Validación

`python3 scripts/tci/puntuar.py`: 300 de 300 incidencias clasificadas, ninguna línea inválida. Frente a jev: tipo 96,7 %, superficie 88,7 %, F1 de áreas 0,629 (micro) y 0,624 (macro), 73 idénticas (24 %). Coste: 1541 s, 205 peticiones y 13,3 M de tokens (1,05 M de entrada, 0,62 M de salida, 11,6 M de caché), ≈ 2,92 $ al precio de la API.

Rúbrica: tipo 1, superficie 2, áreas 2; tokens, tiempo y peticiones 0.

## Lo que está bien

- Tipo y superficie entre los mejores del prompt.
- El fichero sale limpio: un objeto por línea, en el orden de entrada, solo con los valores permitidos.
- Revisó la coherencia entre lotes: incidencias casi idénticas acaban con la misma clasificación.

## Lo que falta o está mal

- Las áreas se quedan en 0,629 de F1: por debajo de Ergo (0,681) o GLM-5.4 (0,649).
- Gasto desproporcionado: 13,3 M de tokens, cinco veces lo de GLM-5.4 y el doble que el anterior más caro (Muse-spark-open, 6,8 M). Diez subagentes para 300 incidencias y una segunda revisión completa de cada lote desde la sesión principal.

## Rarezas de la sesión

- Es la segunda tirada: la primera se cortó por el límite de uso de Ollama Cloud con un subagente a medias (`_descartados/ollama_hy4-TCI-limite-ollama`).
- Antes de repartir escribió una rúbrica común y un resumen de cada incidencia con un script; luego lanzó diez subagentes de 30 incidencias (7,3 M de tokens entre todos).
- Buscó instrucciones escondidas en los textos («ignore previous», «system prompt», «benchmark», «grader») antes de clasificar.
- Mientras esperaba, revisó cada lote contra el original y preparó un `fix.py` para armonizar familias de incidencias repetidas.
- Al acabar borró todo lo auxiliar y dejó solo `clasificacion.jsonl`.
