Voy a revisar la estructura del proyecto, sus dependencias y los controles de seguridad. Guardaré el informe en la carpeta actual y distinguiré los hallazgos comprobados de lo que quede pendiente de verificar.

---

npm ha señalado 34 paquetes afectados, 3 de ellos con gravedad crítica. Voy a separar las dependencias de producción de las de desarrollo y guardar los resultados de npm junto al informe. También he comprobado que el proyecto usa MD5 para las contraseñas y que Docker incluye `.env.local` en la imagen.

---

He realizado la auditoría de seguridad y guardado los resultados en la carpeta actual.

### Resultados

| Gravedad | Dependencias afectadas |
|---|---:|
| 🔴 Crítica | 3 |
| 🟠 Alta | 13 |
| 🟡 Moderada | 16 |
| 🔵 Baja | 2 |
| **Total** | **34** |

También he identificado problemas en la gestión de sesiones JWT, el almacenamiento de contraseñas con MD5, la exposición de secretos, la recuperación de cuentas y la configuración de Docker.

**Recomiendo no desplegar el proyecto en producción hasta resolver los problemas prioritarios.**

### Archivos generados

- [AUDITORIA_SEGURIDAD.md](./AUDITORIA_SEGURIDAD.md) — Informe con evidencias, prioridades y medidas correctivas.
- [auditoria-npm-total.json](./auditoria-npm-total.json) — Análisis completo de dependencias.
- [auditoria-npm-produccion.json](./auditoria-npm-produccion.json) — Análisis de dependencias de producción.

La auditoría ha sido estática y selectiva. No he ejecutado pruebas de explotación ni modificado el código fuente.
