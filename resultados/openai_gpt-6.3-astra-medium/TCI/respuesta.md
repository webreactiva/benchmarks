Voy a revisar el formato y el contenido de `incidencias.jsonl` para clasificar cada incidencia y comprobar que el resultado conserve todos los identificadores.

---

He encontrado 300 incidencias. Algunas se retiraron y ya no tienen detalles técnicos. Para conservar una línea por `id`, usaré `bug` y `app` como valores provisionales cuando falte toda pista sobre el tipo y la superficie. Dejaré `areas` vacío cuando el texto no permita asignar ninguna.

---

He guardado las 300 incidencias en [clasificacion.jsonl](./clasificacion.jsonl), con los campos `id`, `tipo`, `superficie` y `areas`.

- **264** bug
- **28** enhancement
- **8** documentation

He verificado que todos los identificadores estén presentes, sin duplicados, y que las etiquetas sean válidas.

Las incidencias retiradas sin información suficiente tienen valores provisionales `bug`, `app` y `areas: []`. Para Android he utilizado `app`, dado que no figura como superficie independiente.
