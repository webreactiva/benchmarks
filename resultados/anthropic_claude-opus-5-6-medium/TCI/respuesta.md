Voy a leerlas en versión condensada: el título completo y lo esencial del cuerpo.

---

He clasificado las 300 incidencias en `clasificacion.jsonl`, una línea por incidencia, en el mismo orden que el original. Cada línea tiene este formato:

```json
{"id": "codex-51098", "tipo": "bug", "superficie": "CLI", "areas": ["app-server", "sandbox", "remote"]}
```

| | Reparto |
|---|---|
| **Tipo** | 265 bug, 27 enhancement, 8 documentation |
| **Superficie** | 189 app, 84 CLI, 15 codex-web, 10 extension, 2 iOS |
| **Áreas más frecuentes** | windows-os (97), sandbox (47), session (43), connectivity (34), TUI (33) |

Las clasifiqué leyendo el título y el cuerpo. En los textos largos leí una versión recortada (el principio y el final, con el código abreviado), así que puede faltar algún área secundaria que solo aparezca a mitad del texto.

**Incidencias sin información suficiente**
- **Retiradas o abiertas por error, sin contenido técnico:** les puse `bug` / `app` y ninguna área solo por defecto, así que conviene excluirlas de cualquier estadística. Son 52032, 52113, 52205, 52528, 52988, 53128, 53269, 53477, 53499, 53509, 53534, 53590, 53818, 53819, 53971, 54329, 55354, 55399, 55816 y 55866. La 54830 también está retirada; la puse en `iOS` porque lo menciona.
- **Casi vacías:** 53750, 56376, 52594, 55459, 53930 y 54963 están clasificadas con muy pocos indicios.
- **Ajena a Codex:** 55423 trata del contador de una web externa.

**Criterios que puedes querer cambiar**
- **Android:** no hay superficie para Android, así que puse 51269 y 52147 en `app`.
- **"dot" y ChatGPT Work:** van en `app` si ocurren en el escritorio y en `codex-web` si ocurren en la nube o en la web. Las revisiones de GitHub con `@codex` también van en `codex-web`.
- **"Selected model is at capacity":** lo puse en `connectivity` y no en `rate-limits`, porque los afectados aún tenían cuota o no mencionaban haberla agotado.
- **`windows-os`:** lo añadí a casi todo lo ocurrido en Windows, aunque el fallo no sea necesariamente exclusivo de ese sistema.
- **Áreas vacías:** algunas incidencias válidas no encajan en ninguna área de la lista, como los fallos visuales en macOS, y llevan `[]`.
