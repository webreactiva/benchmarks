Voy a clasificar las 300 incidencias. Primero preparo una tabla de clasificación por lotes y luego genero el JSONL validando ids y valores.

---

He clasificado las 300 incidencias y guardado el resultado en `clasificacion.jsonl`.

Cada línea contiene:
- `id`
- `tipo`: `bug`, `enhancement` o `documentation`
- `superficie`: `app`, `CLI`, `extension`, `codex-web` o `iOS`
- `areas`: lista de áreas aplicables

Ejemplo:
```json
{"id": "codex-51098", "tipo": "bug", "superficie": "CLI", "areas": ["app-server", "sandbox"]}
```

Resumen: 264 bugs, 27 enhancements y 9 de documentación.
