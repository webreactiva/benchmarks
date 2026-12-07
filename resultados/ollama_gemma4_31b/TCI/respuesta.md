He clasificado las incidencias de `incidencias.jsonl` analizando el título y el texto de cada una para determinar el tipo, la superficie y las áreas afectadas. Los resultados han sido guardados en `clasificacion.jsonl`.

**Criterios utilizados:**
- **Tipo:** `enhancement` si mencionaba "feature", "add support" o "would like to see"; `documentation` si mencionaba "documentation" o "document supported"; de lo contrario, `bug`.
- **Superficie:** Prioridad en el orden CLI $\rightarrow$ extension $\rightarrow$ codex-web $\rightarrow$ iOS $\rightarrow$ app.
- **Áreas:** Basadas en palabras clave (ej. "daemon" $\rightarrow$ `app-server`, "login" $\rightarrow$ `auth`, "work mode" $\rightarrow$ `computer-use`).
