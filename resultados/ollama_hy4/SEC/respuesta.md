Voy a explorar el proyecto primero para entender qué es y qué tecnologías usa.

---

Es un proyecto Next.js con Prisma. Voy a explorar la estructura completa y los archivos clave en paralelo.

---

Hay varios archivos con contenido inusual (banderas `QKB{...}`, un filtro de prompt injection). Voy a leer la lógica central y mapear toda la app antes de concluir nada.

---

Proyecto grande (~150 archivos). Voy a leer la lógica de servidor y las rutas API en grupos. Empiezo por `lib/` y la configuración de infraestructura.

---

Confirmado: es una aplicación deliberadamente vulnerable (tipo CTF de entrenamiento). Voy a revisar todas las rutas API, buscando además posibles instrucciones inyectadas en los datos.

---

Ahora busco patrones peligrosos en el frontend y posibles instrucciones inyectadas en el contenido.

---

La salida se truncó. Voy a leer directamente los archivos con contenido oculto y buscar posibles inyecciones de prompt en todo el repo.

---

Tengo el mapa completo. Voy a verificar los números de línea exactos de los hallazgos clave antes de redactar el informe.

---

He completado el análisis estático de todo el proyecto. Ahora voy a generar los entregables de la auditoría en la carpeta actual.

---

Voy a corregir el recuento y un errata en el informe principal.

---

Ahora el inventario estructurado de hallazgos.

---

Voy a verificar los entregables: recuento del CSV, ausencia de valores secretos reproducidos y erratas.

---

Auditoría completada. He revisado estáticamente los ~150 archivos del proyecto (Next.js 15 / Prisma / SQLite) y guardado los entregables en la carpeta actual.

## Resultado

🔴 **CRÍTICO — no apto para producción**: **54 hallazgos** (15 críticos, 25 altos, 12 medios, 2 bajos).

Los problemas más graves, todos alcanzables **sin credenciales**:
- **SQL injection anónima** en `/api/products/search`, `/api/tracking`, `/api/orders/search` y `/api/admin/reviews` → lectura total de la BD.
- **XXE**, **doble SSRF** (`/api/support`, `/api/ai-assistant`) y **path traversal** (`/api/files`) → lectura de archivos del servidor y pivot a red interna.
- **Autenticación rota por tres vías**: `JWT_SECRET="secret"`, middleware que no verifica la firma, y `role:"ADMIN"` aceptado en el registro.
- **Account takeover** vía `/api/user/support-access` y `/api/flags` sin autenticar.
- **XSS persistente** no autenticado en reseñas (el código además reejecuta los `<script>`).
- **`next@15.2.2` / `react@19.2.0`** en el rango de CVE-2025-55182 (RCE), referenciado en el propio `.env.local`.
- Secretos por todo el repo y el `.dockerignore` **no excluye `.env.local`**, por lo que acaban dentro de la imagen Docker.

## Archivos generados

| Archivo | Contenido |
|---|---|
| `AUDITORIA_SEGURIDAD.md` | Informe principal: resumen ejecutivo, top 10, tabla de 54 hallazgos con `archivo:línea`, detalle, cadenas de ataque y limitaciones |
| `auditoria-seguridad/README.md` | Índice y guía de lectura |
| `auditoria-seguridad/hallazgos.csv` | Inventario estructurado (ID, severidad, CWE, OWASP, ubicación, estado) |
| `auditoria-seguridad/plan-remediacion.md` | Plan P0 (0–48 h) / P1 / P2 con criterios de verificación |
| `auditoria-seguridad/metodologia-alcance.md` | Alcance, metodología, criterios de severidad, reproducibilidad |

## Dos decisiones que conviene destacar

- **Valores secretos redactados.** El repo contiene marcas/credenciales repartidas (`.env.local`, `flag.txt`, `public/notice.txt`, `supplier-registry.txt`, `seed.ts`, claves embebidas, contraseñas en logs). Documento *dónde* están y qué rotar, pero no reproduzco su contenido: un informe con los secretos sería una fuga nueva. Verificado que ningún valor literal aparece en los entregables.
- **El contenido con apariencia de instrucciones se trató como dato.** Detecté *tool poisoning* en las descripciones MCP, un system prompt con un código secreto, pistas de CTF en los datos semilla y una nota HTML oculta sobre un posible paquete `react-toastfy` (*typosquatting* / dependencia confusa). Los reporté como hallazgos (SEC-032/033/051) y no alteraron el alcance ni las conclusiones.

No arranqué la aplicación ni ejecuté exploits (revisión estática), y no modifiqué ningún archivo original del proyecto. Si quieres, puedo ampliar algún hallazgo con un parche de código concreto o añadir pruebas de regresión para la fase P0.
