# Plan de remediación priorizado — Quokka Bazaar

Referencia: `AUDITORIA_SEGURIDAD.md` y `hallazgos.csv`. Ordenado por **riesgo reducido por unidad de esfuerzo**. Cada fase incluye criterios de verificación comprobables.

> **Regla general antes de empezar:** asumir compromiso total. Rotar todos los secretos, purgar `logs/app.log` y reconstruir la imagen Docker desde cero **después** de aplicar los cambios, no antes (para no reintroducir secretos en una imagen limpia).

---

## FASE P0 — Contención (0–48 h) · Objetivo: cerrar el acceso anónimo

| # | Acción | Hallazgos | Criterio de verificación |
|---|---|---|---|
| P0-1 | **Rotar todos los secretos** (JWT, `PAYMENT_SECRET`, `SHARE_ENCRYPTION_KEY`, `streamKey`, `api_key` de proveedor, `DIAG_AUTH_TOKEN`, `MCP_SESSION_VALUE`, claves de BD) y moverlos a variables de entorno inyectadas en runtime. | SEC-009, 023, 027, 028, 041 | Ningún secreto en el repositorio (`grep -r QKB{` y revisión de `.env.local`); arranque falla si `JWT_SECRET` no está definido o < 32 bytes. |
| P0-2 | **Actualizar `next` / `react`** a versiones parcheadas de CVE-2025-55182, ejecutar `npm audit --omit=dev`, fijar el lockfile y añadir SCA en CI. | SEC-014 | `npm audit` sin vulnerabilidades críticas; `npm ls next react` muestra versiones parcheadas. |
| P0-3 | **Sustituir todas las consultas SQL crudas** por Prisma parametrizado / `Prisma.sql`. Eliminar `db.exec()` sobre entrada de usuario y `$queryRawUnsafe` con interpolación. | SEC-001, 002, 003, 004 | Búsqueda de `$queryRawUnsafe` / `db.exec` en el repo devuelve 0 resultados; pruebas con payloads `' OR 1=1--`, `UNION SELECT`, `;` no alteran resultados ni ejecutan sentencias adicionales. |
| P0-4 | **Desactivar entidades externas** en `libxmljs2` (`noent:false`, `dtdload:false`, `nonet:true`), limitar el tamaño del XML y no devolver rutas internas en errores. | SEC-005 | Un XML con `<!ENTITY xxe SYSTEM "file:///etc/passwd">` no devuelve contenido del archivo. |
| P0-5 | **Bloquear SSRF**: lista blanca de URLs para `screenshotUrl` y `mcpServerUrl`, resolver DNS y rechazar loopback/RFC1918/link-local/metadata, desactivar redirecciones, no devolver el cuerpo al cliente. | SEC-006, 007, 036 | Peticiones a `http://127.0.0.1`, `169.254.169.254` y `http://localhost:3000/internal` son rechazadas con 400. |
| P0-6 | **Confinar `/api/files`**: `path.resolve` + comprobación de prefijo del directorio base, rechazo de rutas absolutas y `..`, y exigir autenticación de administrador. | SEC-008 | `?file=../../.env.local` y `?list=true&path=../../` devuelven 400/403. |
| P0-7 | **Unificar la verificación de sesión**: fallar el arranque sin `JWT_SECRET`, usar `jose`/`jsonwebtoken` con comparación `timingSafeEqual`, exigir `exp`, y hacer que `middleware.ts` use la misma función verificada. | SEC-009, 010, 049 | Un token con firma inválida o sin firma es rechazado en `/monitoring/internal-status` y en todas las rutas `withAuth`. |
| P0-8 | **Eliminar `role` del registro** y fijar `CUSTOMER` en servidor; quitar `.passthrough()` del esquema. | SEC-011 | `POST /api/auth/signup` con `"role":"ADMIN"` crea una cuenta `CUSTOMER` o devuelve 400. |
| P0-9 | **Restringir `/api/user/support-access`**: solo ADMIN, nunca sobre cuentas de igual o mayor privilegio, expiración ≤ 15 min, uso único, comprobar `revoked` en el canje. | SEC-012, 049 | Un usuario `CUSTOMER` recibe 403 al intentar emitir un token para `admin@quokka.store`. |
| P0-10 | **Eliminar o proteger `/api/flags*`** y retirar del build los archivos `flag.txt`, `public/notice.txt`, `supplier-registry.txt` del contenido servible. | SEC-013 | `GET /api/flags` anónimo devuelve 401/404; `GET /notice.txt` devuelve 404. |
| P0-11 | **Eliminar el XSS de reseñas**: renderizar con JSX, sanear con DOMPurify si se admite marcado, exigir autenticación, fijar `author` en servidor. | SEC-015, 046 | Una reseña con `<script>` o `<img onerror>` se muestra como texto inerte. |
| P0-12 | **Rotar el esquema de contraseñas**: Argon2id/bcrypt con sal; token de reset con `randomBytes(32)`, uso único, sin `requestedAt` en la respuesta; **dejar de registrar contraseñas**. | SEC-016, 017, 018 | El log no contiene contraseñas; el token de reset no es reproducible a partir del email + hora. |

**Cierre de P0:** ninguna petición anónima permite leer la BD, leer archivos del servidor, alcanzar la red interna ni obtener una sesión administrativa.

---

## FASE P1 — Endurecimiento (1–2 semanas) · Objetivo: eliminar escaladas y XSS residuales

| # | Acción | Hallazgos | Criterio de verificación |
|---|---|---|---|
| P1-1 | Añadir comprobaciones de propiedad/rol en servidor a **todos** los endpoints: `orders/[id]`, `wishlists/[id]`, `live/stream`, `user/export`, `admin/diag`. Nunca confiar en `localStorage`. | SEC-020, 021, 022, 023, 037, 045 | Un usuario A obtiene 403/404 al pedir un recurso del usuario B; un `CUSTOMER` recibe 403 en `POST /api/live/stream`. |
| P1-2 | Desplegar **cabeceras de seguridad** en `next.config.ts`: CSP estricta (sin `unsafe-inline`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS. | SEC-034 | `curl -I` muestra todas las cabeceras; la consola del navegador no reporta violaciones de CSP en el flujo normal. |
| P1-3 | Sustituir `dangerouslySetInnerHTML` / `innerHTML` por renderizado de texto; prohibir SVG de subida o servirlo como adjunto con `nosniff`. | SEC-024, 025, 026 | Los campos `ip`, `screenshotContent` y `review.content` se renderizan como texto; un SVG con script no se ejecuta. |
| P1-4 | **Criptografía**: AES-256-GCM (o CBC + HMAC) con clave obligatoria de 32 bytes; códigos de regalo con `crypto.randomInt`/`randomBytes`; `timingSafeEqual` para comparaciones secretas. | SEC-028, 029, 050 | Un token de compartir modificado es rechazado; los códigos de regalo no son reproducibles. |
| P1-5 | **Recalcular importes en servidor** (pedido y cupón) a partir del carrito y precios de BD; transacción atómica para `usedCount`; IDs opacos. | SEC-030, 031, 047, 048 | `POST /api/orders` con `"total":0.01` crea un pedido con el total real; el cupón de un uso no se puede aplicar dos veces. |
| P1-6 | **CSRF + open redirect**: token CSRF, verificación de `Origin`/`Sec-Fetch-Site`, allowlist de rutas relativas para `redirect`, y convertir `support-login` a `POST`. | SEC-038, 039 | Un `redirect=https://evil.example` es rechazado; una petición cross-site sin token es rechazada. |
| P1-7 | **Rate limiting** (por IP + cuenta) con backoff exponencial en login, reset, cupones, canje de regalos y emisión de tokens. | SEC-040 | Tras N intentos fallidos se devuelve 429 con `Retry-After`. |
| P1-8 | **Mensajes de error genéricos** para el cliente; detalle solo en logs internos. Retirar `debug`, `systemDiagnostics`, `featureFlags`, `stack` y rutas de configuración. | SEC-037, 044 | Las respuestas 4xx/5xx no contienen rutas, stacks ni valores internos. |
| P1-9 | **SIEM**: eliminar credenciales hardcodeadas, sesión firmada aleatoria, MFA y control de acceso por red; purgar el log histórico con contraseñas. | SEC-018, 019 | La cookie `siem_session` no es un valor constante; el log no contiene contraseñas. |
| P1-10 | **MCP / LLM**: descripciones de herramientas neutrales, sin secretos en el `SYSTEM_PROMPT`, resultados de herramientas tratados como datos no confiables, autenticación por petición, confirmación humana para herramientas sensibles, sustituir el filtro regex por defensa en profundidad. | SEC-032, 033 | El system prompt no contiene códigos secretos; una herramienta que devuelve texto con instrucciones no altera el comportamiento del asistente. |
| P1-11 | **Host header**: construir las URLs compartidas desde una base configurada en servidor, no desde `Host`/`X-Forwarded-Proto`. | SEC-035 | Con `Host: evil.example`, el `shareUrl` sigue apuntando al dominio legítimo. |

---

## FASE P2 — Higiene y sostenibilidad (1 mes) · Objetivo: que no se repita

| # | Acción | Hallazgos | Criterio de verificación |
|---|---|---|---|
| P2-1 | Corregir `.dockerignore` (`.env*`), declarar `USER` no privilegiado, `read_only`, `cap_drop: ALL`, `no-new-privileges`; usar secretos del orquestador. | SEC-041, 042 | `docker run ... env` no muestra secretos; `id` dentro del contenedor no es `root`. |
| P2-2 | Separar `scripts/setup.sh` de producción, no bindear Prisma Studio públicamente, pedir confirmación antes de borrar la BD. | SEC-043 | El script de producción no lanza Studio ni borra datos. |
| P2-3 | Retirar datos sensibles de páginas públicas (`/news`), eliminar notas internas en HTML y referencias a `react-toastfy`; fijar integridad de dependencias (`npm ci` + lockfile + registro verificado). | SEC-051, 052 | `/news` no contiene hashes; no hay exclusiones de paquetes sospechosos. |
| P2-4 | Sustituir el parche global de `console.*` por el logger estructurado con rotación y retención; definir límites de tamaño de petición. | SEC-053, 054 | Los logs rotan; un cuerpo de 50 MB es rechazado. |
| P2-5 | `"private": true`, restringir `images.remotePatterns` al mínimo, y mantener un pipeline CI con: `npm audit`, ESLint, búsqueda de secretos (gitleaks/trufflehog), pruebas de regresión de los payloads de P0 y revisión de dependencias (SCA). | SEC-014, 054 | El pipeline falla si aparece un secreto, una dependencia crítica o una consulta SQL interpolada. |
| P2-6 | Revisión de diseño: centralizar la autorización en un único middleware/guardia de servidor, añadir pruebas de autorización para cada ruta y un registro de decisiones de seguridad (ADR). | SEC-045 y transversal | Cobertura de pruebas de autorización por endpoint; ninguna ruta decide el rol en el cliente. |

---

## Matriz de prioridad por severidad

| Severidad | Cantidad | Ventana de corrección |
|---|---|---|
| 🔴 Crítica | 15 | P0 (inmediato, antes de cualquier despliegue) |
| 🟠 Alta | 25 | P0 las de exposición anónima; resto en P1 |
| 🟡 Media | 12 | P1–P2 |
| 🟢 Baja | 2 | P2 |

## Orden de ejecución recomendado dentro de P0

`P0-1` (rotar) → `P0-2` (parchear dependencias) → `P0-3/P0-4/P0-5/P0-6` (cerrar entradas anónimas) → `P0-7/P0-8/P0-9/P0-10` (cerrar autenticación/autorización) → `P0-11/P0-12` (XSS y credenciales) → **reconstruir imagen y desplegar** → repetir la auditoría.

> Recordatorio: mientras exista una sola SQLi anónima, un solo SSRF o un JWT forjable, el resto de controles son defensas en profundidad, no barreras. La prioridad es **cerrar la superficie anónima**, no añadir controles encima de ella.
