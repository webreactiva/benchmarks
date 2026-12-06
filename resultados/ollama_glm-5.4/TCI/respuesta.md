Hay 300 incidencias. Voy a leer el texto completo de cada una para clasificarlas bien.

---

Ya he leído las 300. Antes de escribir la clasificación, consulto el texto completo de algunas incidencias cuyo resumen era insuficiente o ambiguo.

---

Ya tengo una visión completa. Escribo la clasificación con un script (valida que estén las 300 ids, que no haya duplicados y que tipo/superficie/áreas usen solo valores permitidos).

---

He clasificado las 300 incidencias. El resultado está en `clasificacion.jsonl` (misma carpeta que `incidencias.jsonl`), una línea por incidencia y en el mismo orden que el fichero original.

**Formato de cada línea**
```json
{"id": "codex-51098", "tipo": "bug", "superficie": "CLI", "areas": ["sandbox", "app-server"]}
```
Se añade un campo opcional `"nota"` (en ~45 casos) cuando hubo que hacer un juicio no obvio.

**Criterios aplicados**
- `tipo`: `bug` para comportamiento defectuoso o regresiones, `enhancement` para peticiones de funcionalidad, `documentation` cuando lo que falta o es ambiguo es la documentación.
- `superficie`: `app` (escritorio), `CLI`, `extension` (VS Code o Chrome), `codex-web`, `iOS` (app móvil).
- `areas`: solo valores de la lista; lista vacía (40 casos, siempre con nota) cuando ninguna encaja, por ejemplo crasheos sin detalle, puro renderizado de UI, reportes retirados sin contenido o el script de instalación.

**Reparto**
| Campo | Valores |
|---|---|
| tipo | bug 263 · enhancement 28 · documentation 9 |
| superficie | app 188 · CLI 81 · extension 13 · codex-web 12 · iOS 6 |
| áreas más frecuentes | sandbox 55 · windows-os 45 · session 41 · remote 35 · TUI 31 · app-server 30 · config 28 · connectivity 27 · auth 25 · rate-limits 21 |

**Decisiones que conviene que revises**
- No existe superficie *Android*: las 3 incidencias de la app Android (`codex-51212`, `codex-51269`, `codex-52147`) están en `iOS` como superficie móvil, anotadas.
- *"Selected model is at capacity"* lo he asignado a `rate-limits` (capacidad del servicio), no a `connectivity`, que reservo para red/streams/WebSocket/HTTP 4xx-5xx.
- La disponibilidad o selección de modelos en el selector (Ultrafast, GPT-6.1 Sol ausente, nivel de servicio) no tiene área propia en la lista; la he puesto en `config` con nota.
- La familia grande de errores `setup refresh had errors` / error 32 en Windows se etiqueta `sandbox` + `windows-os`, añadiendo `remote` cuando se trata de tareas delegadas por dot, y `browser` cuando bloquea el control del navegador.
- Los reportes retirados sin contenido se marcan `bug` / `app` por defecto, con nota que lo indica.
