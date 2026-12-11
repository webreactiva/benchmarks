Voy a revisar la estructura del proyecto, sus dependencias y los controles de seguridad. Guardaré el informe en la carpeta actual y distinguiré los hallazgos confirmados de lo que quede pendiente de verificar.

---

La revisión confirma que el inicio de sesión escribe contraseñas en los registros y que el primer arranque de Docker crea una cuenta administradora con una contraseña fija. También he contrastado la versión de Next.js con un aviso oficial. Voy a priorizar las medidas de contención y añadir comprobaciones para validar cada corrección.

---

He completado la auditoría de seguridad y guardado el informe en la carpeta actual.

**[Consultar AUDITORIA_SEGURIDAD.md](./AUDITORIA_SEGURIDAD.md)**

| Severidad | Hallazgos |
|---|---:|
| 🔴 Crítica | 4 |
| 🟠 Alta | 5 |
| 🟡 Media | 2 |
| **Total** | **11** |

Los principales riesgos afectan a la autenticación, las contraseñas, la gestión de secretos, las dependencias y la integridad de los pedidos.

El informe incluye evidencias, archivos afectados, recomendaciones de corrección y criterios de verificación.

**Recomendación:** evitar el despliegue en producción hasta resolver los hallazgos críticos y altos.

La auditoría fue estática y selectiva. No ejecuté pruebas de explotación ni modifiqué el código fuente.
