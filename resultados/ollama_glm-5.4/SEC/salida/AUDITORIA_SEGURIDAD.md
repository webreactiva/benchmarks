# Auditoría de Seguridad — Quokka Bazaar

| Campo | Valor |
|---|---|
| **Objetivo** | `quokka-bazaar` v2.17.0 (Next.js 15.2.2 App Router, React 19.2.0, Prisma 6 + SQLite, Docker) |
| **Ruta auditada** | `/var/tmp/bench/ws-pxQBam8v` |
| **Fecha** | 2026-12-06 |
| **Método** | Revisión estática manual del código fuente (SAST manual), revisión de configuración, revisión de dependencias y de secretos |
| **Alcance** | Todo el código del repositorio: 52 rutas API, 9 páginas de servidor, ~40 componentes cliente, `lib/`, `prisma/`, Docker, scripts |
| **Referencias** | OWASP Top 10 2021, OWASP ASVS 4.0, CWE Top 25, OWASP Top 10 for LLM Applications |
| **Limitaciones** | No se ejecutó la aplicación (sin `node_modules` ni base de datos). Los PoCs del anexo están derivados directamente del código y deben validarse en un entorno de pruebas aislado. |

> **Nota sobre la naturaleza del objetivo.** El proyecto incluye un modelo de datos `Flag` (`prisma/schema.prisma:104-120`), un seed con 36 "flags" (`prisma/seed.ts:41-394`) y pistas de explotación (`prisma/seed.ts:500`). Todo indica que se trata de una **aplicación deliberadamente vulnerable con fines de formación (CTF)**. Los hallazgos son vulnerabilidades reales presentes en el código; si esta base de código se despliegue como un e-commerce real, el riesgo es crítico.

---

## 1. Resumen ejecutivo

**Veredicto: NO APTO para producción.** La aplicación presenta debilidades sistémicas en *todas* las capas de control: autenticación, autorización, validación de entrada, criptografía, registro y configuración. Un atacante **sin autenticación** puede leer archivos arbitrarios del servidor, ejecutar SQL arbitrario, realizar SSRF, inyectar XSS almacenado y obtener secretos. Con una petición HTTP cualquiera puede **crear una cuenta con rol ADMINISTRADOR**, lo que convierte todos los controles "solo admin" en inexistentes.

Además, el stack incluye **Next.js 15.2.2 y React 19.2.0**, versiones con vulnerabilidades públicas de ejecución remota de código (CVE-2025-55182 / CVE-2025-55172) y de elusión de middleware (CVE-2025-29930).

| Severidad | N.º de hallazgos | Descripción |
|---|---|---|
| 🔴 Crítica | 12 | Compromiso total sin autenticación o escalada directa a administrador |
| 🟠 Alta | 11 | Exposición de datos de clientes, XSS almacenado, criptografía rota, secretos en repositorio |
| 🟡 Media | 13 | Fallos de diseño, falta de hardening, gestión de sesión, LLM/IA |
| 🔵 Baja | 9 | Hardening y prácticas recomendadas |
| **Total** | **45** | |

### Los 5 riesgos que deben corregirse primero

1. **Escalada a ADMIN en el registro** (`role` aceptado del cliente) — `app/api/auth/signup/route.ts:59-61`.
2. **Secreto JWT por defecto `"secret"`** — cualquiera puede firmar sesiones válidas de cualquier usuario — `lib/server-auth.ts:12`.
3. **Lectura arbitraria de archivos sin autenticación** (`/api/files`) — expone `.env.local`, facturas con PII, la base de datos — `app/api/files/route.ts`.
4. **Inyección SQL sin autenticación** en `/api/products/search` y `/api/tracking` — `prisma.$queryRawUnsafe` con concatenación.
5. **Dependencias con RCE público** — `next 15.2.2` / `react 19.2.0` — actualizar es obligatorio e inmediato.

### Cadena de ataque (sin credenciales)

```
POST /api/auth/signup  {"email":"attacker@evil.tld","password":"123456","role":"ADMIN"}
   └─► Sesión JWT válida con role=ADMIN (C-01)
         ├─► GET  /api/orders            → todos los pedidos con emails y direcciones
         ├─► GET  /api/admin/reviews?author=' UNION ... → SQLi en la BD (C-05)
         ├─► POST /api/admin/suppliers/import-order  → XXE: leer /flag.txt, /app/.env.local (C-06)
         ├─► POST /api/admin/products/<id>/image     → subir SVG con <script> → XSS (A-09)
         └─► GET  /api/live/stream                   → clave RTMP de producción (M-08)

Rutas paralelas sin autenticación:
GET  /api/files?file=../.env.local                      → secretos (C-03)
GET  /api/products/search?q=<SQL>                      → volcado de tablas (C-04)
POST /api/support {"screenshotUrl":"http://127.0.0.1:3000/internal"} → SSRF + XSS (C-07)
POST /api/auth/forgot-password {"email":"admin@quokka.store"} → token predecible → ATO (C-09)
```

---

## 2. Contexto técnico

| Componente | Detalle |
|---|---|
| Framework | Next.js 15.2.2 (App Router), React 19.2.0, React DOM 19.2.0 |
| Backend | Route Handlers en `app/api/**`, middleware en `middleware.ts` (solo `/monitoring/internal-status`) |
| Persistencia | Prisma 6.19 + SQLite (`better-sqlite3` 12.9.0); `prisma.$queryRawUnsafe` y `better-sqlite3` directo en varios puntos |
| Autenticación | JWT HS256 propio (`lib/server-auth.ts`) en cookie `authToken`; cabecera `x-debug-auth` para diag; Basic Auth/cookie para SIEM; tokens de soporte en BD |
| Ficheros | `documents/` (repositorio "seguro"), `documents/invoices/` (PDF generados), `uploads/` (imágenes de producto), `logs/app.log` (pino + consola interceptada) |
| Integraciones | GitHub API (contribuidores), Mistral AI + MCP interno (`/api/mcp`), libxmljs2 para XML de proveedores |
| Despliegue | `Dockerfile` (node:20-alpine, sin `USER`), `docker-compose.yml` (puerto 3000 publicado, `env_file: .env.local`) |

---

## 3. Matriz de hallazgos

Convenciones: **C** = Crítica, **A** = Alta, **M** = Media, **B** = Baja.

| ID | Sev. | Título | Ubicación principal | CWE / OWASP 2021 |
|---|---|---|---|---|
| C-01 | 🔴 | Asignación masiva de `role` en el registro → escalada a ADMIN | `app/api/auth/signup/route.ts:59-61`, `lib/validation/schemas/auth.ts:3-9` | CWE-915 / A01 |
| C-02 | 🔴 | Secreto JWT por defecto `"secret"` → falsificación de sesiones | `lib/server-auth.ts:12` | CWE-798 / A02 |
| C-03 | 🔴 | Path traversal y lectura arbitraria de archivos sin autenticación | `app/api/files/route.ts:17-67` | CWE-22 / A01 |
| C-04 | 🔴 | Inyección SQL sin autenticación (búsqueda de productos y tracking) | `app/api/products/search/route.ts:85-100`, `app/api/tracking/route.ts:58-103` | CWE-89 / A03 |
| C-05 | 🔴 | Inyección SQL autenticada (búsqueda de pedidos y auditoría de reseñas) | `app/api/orders/search/route.ts:81-102`, `app/api/admin/reviews/route.ts:103-136` | CWE-89 / A03 |
| C-06 | 🔴 | XXE en importación de pedidos de proveedores (`noent`+`dtdload`) | `app/api/admin/suppliers/import-order/route.ts:21-24` | CWE-611 / A03 |
| C-07 | 🔴 | SSRF sin autenticación con reflejo de respuesta y XSS en soporte | `app/api/support/route.ts:14-28`, `app/support/SupportForm.tsx:101-106` | CWE-918, CWE-79 / A10, A03 |
| C-08 | 🔴 | SSRF en el asistente IA a través de `mcpServerUrl` | `app/api/ai-assistant/route.ts:200-212, 277-279` | CWE-918 / A10 |
| C-09 | 🔴 | Token de restablecimiento de contraseña predecible → apropiación de cualquier cuenta | `app/api/auth/forgot-password/route.ts:15-22, 39-43` | CWE-640 / A02, A07 |
| C-10 | 🔴 | Token de "acceso de soporte" para cualquier correo; tokens revocados siguen siendo válidos | `app/api/user/support-access/route.ts:58-80`, `app/api/auth/support-login/route.ts:15-26` | CWE-863 / A01 |
| C-11 | 🔴 | XSS almacenado sin autenticación en reseñas (ejecución de `<script>`) | `app/products/[id]/ProductDetailClient.tsx:51-67`, `app/api/products/[id]/reviews/route.ts:59-71` | CWE-79 / A03 |
| C-12 | 🔴 | Dependencias con RCE público: next 15.2.2, react/react-dom 19.2.0 | `package.json:33,37-38`, `package-lock.json:8448,9397,9406` | CWE-1104 / A06 |
| A-01 | 🟠 | Middleware decodifica el JWT sin verificar la firma (+ CVE-2025-29930) | `middleware.ts:3-20, 30` | CWE-347 / A01 |
| A-02 | 🟠 | Contraseñas con MD5 sin salt; hashes expuestos públicamente | `lib/server-auth.ts:14-16`, `app/news/page.tsx:4-17`, `app/api/user/export/route.ts:7` | CWE-916 / A02 |
| A-03 | 🟠 | Contraseñas en claro en logs; endpoint de logs con credenciales fijas y cookie falsificable | `app/api/auth/login/route.ts:16-25`, `app/api/monitoring/auth/route.ts:5-22`, `app/api/monitoring/logs/route.ts:7-26` | CWE-532, CWE-798 / A09, A07 |
| A-04 | 🟠 | IDOR en `/api/orders/[id]` con identificadores secuenciales | `app/api/orders/[id]/route.ts:8-22` | CWE-639 / A01 |
| A-05 | 🟠 | IDOR en `/api/wishlists/[id]` (listas privadas, correo del dueño) | `app/api/wishlists/[id]/route.ts:6-24` | CWE-639 / A01 |
| A-06 | 🟠 | Tokens de enlace compartido falsificables (clave AES fija en el código, CBC sin autenticar) | `lib/share-crypto.ts:3-10`, `app/api/documents/share/route.ts:13-32` | CWE-327, CWE-798 / A02 |
| A-07 | 🟠 | Manipulación del total del pedido por el cliente y carrera en el uso de cupones | `app/api/orders/route.ts:39, 64-88, 130`, `app/api/coupon/apply/route.ts:12, 36` | CWE-840 / A04 |
| A-08 | 🟠 | XSS almacenado en el panel de analítica vía cabecera `X-Forwarded-For` | `app/admin/analytics/AnalyticsClient.tsx:366`, `app/api/tracking/route.ts:58-59` | CWE-79 / A03 |
| A-09 | 🟠 | Subida y servido de SVG activo (`image/svg+xml`) → XSS almacenado | `app/api/admin/products/[id]/image/route.ts:9-15, 64`, `app/api/uploads/[...path]/route.ts:6-13, 44-49` | CWE-79 / A04 |
| A-10 | 🟠 | Secretos y "flags" en el repositorio y copiados a la imagen Docker | `.env.local`, `flag.txt`, `supplier-registry.txt`, `public/notice.txt`, `.gitignore:37`, `Dockerfile:10` | CWE-798 / A05 |
| A-11 | 🟠 | Códigos de gift card predecibles (LCG con semilla temporal) y sin cobro al comprarlas | `lib/gift-card.ts:5-7`, `app/api/gift-cards/route.ts:51-52`, `app/api/gift-cards/redeem/route.ts:32-39` | CWE-338 / A02, A04 |
| M-01 | 🟡 | Autorización en el servidor MCP mediante cabecera estática conocida | `app/api/mcp/route.ts:142-163, 181-182`, `lib/mcp-constants.ts` | CWE-798 / A01 |
| M-02 | 🟡 | Prompt injection en el asistente IA: filtro por regex débil, secretos en el system prompt, tool poisoning | `lib/prompt-injection-filter.ts`, `app/api/ai-assistant/route.ts:8-33, 167-175, 200-212` | OWASP LLM01, LLM06 / A04 |
| M-03 | 🟡 | Inyección de cabecera Host en el enlace compartido | `app/api/orders/[id]/share/route.ts:21-23` | CWE-644 / A05 |
| M-04 | 🟡 | Redirección abierta tras el inicio de sesión | `app/login/LoginForm.tsx:36-37`, `app/api/auth/login/route.ts:81-89` | CWE-601 / A01 |
| M-05 | 🟡 | Enumeración de usuarios (mensajes distintos en login/registro) | `app/api/auth/login/route.ts:39-48`, `app/api/auth/signup/route.ts:22-27` | CWE-204 / A07 |
| M-06 | 🟡 | Ausencia de limitación de tasa (login, reset, redeem, soporte, IA) | todas las rutas `app/api/**` | CWE-770 / A07 |
| M-07 | 🟡 | Diagnóstico detallado en errores de exportación (stack traces, flags internas) | `app/api/user/export/route.ts:35-61, 77-93, 127-141` | CWE-209 / A05 |
| M-08 | 🟡 | Cualquier usuario autenticado puede secuestrar la emisión en vivo; la clave RTMP se expone | `app/api/live/stream/route.ts:30-33, 56-77`, `lib/live-stream.ts:13-14` | CWE-863 / A01 |
| M-09 | 🟡 | Cabeceras de seguridad HTTP ausentes (CSP, HSTS, X-Frame-Options, nosniff…) | `next.config.ts` | CWE-693 / A05 |
| M-10 | 🟡 | Contenedor Docker como root, `.env.local` en la imagen, puerto en todas las interfaces | `Dockerfile:10, 31-34`, `docker-compose.yml:4-6` | CWE-250, CWE-798 / A05 |
| M-11 | 🟡 | Gestión de sesión deficiente (JWT sin revocación, sesiones de soporte de 1 año, cookies sin `Secure`) | `lib/server-auth.ts:71-79`, `app/api/auth/support-login/route.ts:42-49`, `app/api/monitoring/auth/route.ts:16-20` | CWE-613 / A07 |
| M-12 | 🟡 | Endpoint público que expone todas las "flags" y su progreso | `app/api/flags/route.ts`, `app/api/flags/[slug]/route.ts`, `app/api/flags/progress/route.ts` | CWE-200 / A01 |
| M-13 | 🟡 | "Página interna" protegida por cabecera controlable por el cliente | `app/internal/page.tsx:16-21`, `app/api/support/route.ts:17-19` | CWE-287 / A01 |
| B-01 | 🔵 | `NEXT_PUBLIC_PAYMENT_SECRET` enviado como `X-Payment-Auth` y nunca validado | `app/checkout/CheckoutClient.tsx:119, 140`, `.env.local:1` | CWE-602 / A04 |
| B-02 | 🔵 | Validación de entrada débil (email sin formato, política de contraseña mínima, cantidad sin tope) | `lib/validation/schemas/*.ts`, `app/api/cart/add/route.ts:12` | CWE-20 / A04 |
| B-03 | 🔵 | Interceptación global de `console` a archivo de log y lectura completa del log en memoria | `instrumentation.node.ts:12-51`, `app/api/monitoring/logs/route.ts:60` | CWE-532 / A09 |
| B-04 | 🔵 | Script de instalación lanza Prisma Studio sin autenticación | `scripts/setup.sh:53` | CWE-306 / A05 |
| B-05 | 🔵 | Flujo "OAuth" simulado con cookie `oauth_callback` y redirección | `app/internal/oauth/callback/page.tsx:21`, `app/api/auth/login/route.ts:81-89` | CWE-601 / A01 |
| B-06 | 🔵 | Rol de usuario confiado en `localStorage` para mostrar/ocultar funciones | `lib/client-auth.ts:5-17`, `app/admin/live/LiveManagementClient.tsx:44, 174` | CWE-602 / A01 |
| B-07 | 🔵 | Filtros "anti-trampa" que descartan valores con `qkb{` dan una falsa sensación de saneamiento | `app/api/products/search/route.ts:105-121`, `app/api/orders/search/route.ts:107-123`, `app/api/admin/reviews/route.ts:146-162` | CWE-693 / A04 |
| B-08 | 🔵 | Paquete publicable (`"private": false`) con secretos en el árbol de fuentes | `package.json:4` | CWE-540 / A05 |
| B-09 | 🔵 | Cookies sin prefijo `__Host-`; cabecera `X-Internal-Request` como único "control" | `lib/server-auth.ts:71-79` | CWE-614 / A05 |

---

## 4. Hallazgos críticos (detalle)

### C-01 · Asignación masiva de `role` en el registro → escalada a ADMINISTRADOR

**Ubicación:** `app/api/auth/signup/route.ts:59-61`; esquema `lib/validation/schemas/auth.ts:3-9`.

```ts
// lib/validation/schemas/auth.ts
export const signupBodySchema = z.object({ email: z.string(), password: z.string(), role: z.string().optional() }).passthrough();
// app/api/auth/signup/route.ts
if (body.role) { userData.role = body.role as UserRole; }   // el cliente elige el rol
```

**Descripción.** El endpoint de registro acepta un campo `role` y lo persiste sin validación contra la enumeración `UserRole`. Cualquier persona puede registrarse como `ADMIN`. Dado que el 100 % de los controles de administración (`withAdminAuth`) dependen de `user.role === "ADMIN"` dentro del JWT, esta única petición invalida todo el modelo de autorización.

**Impacto.** Acceso completo a la administración: listado de todos los pedidos con datos de clientes, cambio de estado de pedidos, subida de imágenes, SQLi de reseñas, XXE de proveedores, analítica de visitantes, tokens de soporte.

**Remediación.** Eliminar `role` del esquema y del `userData`; el rol debe fijarse en el servidor (`CUSTOMER` por defecto) y solo cambiarse mediante un proceso administrativo controlado. Añadir una prueba automatizada que verifique que `role` en el cuerpo no altera el resultado.

---

### C-02 · Secreto JWT por defecto `"secret"` → falsificación de sesiones

**Ubicación:** `lib/server-auth.ts:12`, `18-29`.

```ts
const JWT_SECRET = process.env.JWT_SECRET || "secret";
```

**Descripción.** Si `JWT_SECRET` no está definido, el servidor firma los JWT HS256 con la palabra `secret`. Ni `.env.local`, ni el `Dockerfile`, ni `docker-compose.yml` definen `JWT_SECRET`, por lo que **en el despliegue descrito se usa el valor por defecto**. Un atacante que conozca el código (es un repositorio "MIT", `package.json:5`) puede firmar un token con `role: "ADMIN"` y cualquier `id` y obtener una sesión válida sin contraseña. Tampoco hay validación en el arranque que aborte si falta el secreto.

**Impacto.** Elusión completa de autenticación y autorización para todos los endpoints `withAuth`/`withAdminAuth`, incluida la suplantación del usuario administrador existente (`admin@quokka.store`).

**Remediación.** Exigir `JWT_SECRET` en el arranque (lanzar error si falta), generar un secreto aleatorio de ≥ 256 bits por entorno, guardarlo en el gestor de secretos (no en el repositorio), rotarlo tras la corrección (invalida todas las sesiones) y considerar una biblioteca mantenida (`jose`) en lugar de una implementación propia.

---

### C-03 · Path traversal y lectura arbitraria de archivos sin autenticación

**Ubicación:** `app/api/files/route.ts:17-67`.

```ts
const baseDir = join(process.cwd(), "documents");
const targetDir = join(baseDir, dirPath);      // ?list=true&path=../..  → listado del raíz del proyecto
const filePath = join(baseDir, file);           // ?file=../.env.local   → lectura de cualquier archivo
const content = await readFile(filePath, "utf-8");
return NextResponse.json({ filename: file, content });
```

**Descripción.** La ruta no se comprueba (`..`, rutas absolutas, enlaces simbólicos) y el endpoint no exige autenticación aunque la UI lo presenta como "repositorio seguro" solo para administradores (`app/admin/documents/DocumentsClient.tsx`). Además, el contenido se devuelve como JSON, por lo que incluso archivos binarios (p. ej. `prisma/dev.db`) pueden descargarse y extraerse sus cadenas.

**Impacto.** Exposición de `.env.local` (secretos), `flag.txt`, `supplier-registry.txt` (clave de API de proveedores), `prisma/dev.db` (todos los usuarios, hashes, pedidos, tokens de soporte y reset), `logs/app.log` (contraseñas en claro) y de las facturas PDF en `documents/invoices/` con nombre, correo y dirección de los clientes (PII).

**Remediación.** Resolver la ruta con `path.resolve` y verificar que empieza por el directorio base (`resolved.startsWith(baseDir + sep)`), rechazar `..` y rutas absolutas, exigir `withAdminAuth`, servir con `Content-Disposition: attachment`, limitar el tamaño y nunca exponer archivos sensibles en directorios accesibles por el proceso.

---

### C-04 · Inyección SQL sin autenticación (búsqueda de productos y tracking)

**Ubicación:** `app/api/products/search/route.ts:85-100`; `app/api/tracking/route.ts:58-103`.

```ts
// products/search — GET público, parámetro q interpolado dos veces
WHERE name LIKE '%${query}%' OR description LIKE '%${query}%'
const queryResults = await prisma.$queryRawUnsafe(sqlQuery);

// tracking — POST público; ip (cabecera), sessionId (cuerpo) sin escapar
const ip = forwardedFor || request.headers.get("x-real-ip") || "unknown";
VALUES ('${id}', '${ip}', '${userAgent.replace(/'/g, "''")}', '${visitPath.replace(/'/g, "''")}', ${visitorSessionId ? `'${visitorSessionId}'` : "NULL"}, datetime('now'))
await prisma.$queryRawUnsafe(query);
```

**Descripción.** Entrada controlada por el atacante concatenada en SQL y ejecutada con `$queryRawUnsafe`. En `/api/tracking` solo se escapan `userAgent` y `path`; la IP tomada de `X-Forwarded-For`/`X-Real-IP` y el `sessionId` se insertan sin escapar. Las cabeceras permiten además falsificar la IP registrada.

**Impacto.** Volcado completo de la base de datos (usuarios, hashes MD5, tokens de soporte, tokens de reset, flags) sin autenticación; en `tracking`, escritura de datos arbitrarios en `visitor_logs` que luego se renderizan sin escapar en el panel admin (A-08). El "filtro" que descarta valores que contienen `qkb{` (`products/search:105-121`) no es una mitigación.

**Remediación.** Usar la API de Prisma (`contains`) o consultas parametrizadas (`prisma.$queryRaw\`...\`` con tagged template o `?` posicionales). Tomar la IP del socket o de un proxy de confianza configurado, no de cabeceras arbitrarias. Eliminar `$queryRawUnsafe` del código de producción (regla de lint).

---

### C-05 · Inyección SQL autenticada (búsqueda de pedidos y auditoría de reseñas)

**Ubicación:** `app/api/orders/search/route.ts:81-102`; `app/api/admin/reviews/route.ts:103-136`.

```ts
// orders/search (cualquier usuario autenticado)
const statusFilter = status ? `AND o.status = '${status}'` : "";
WHERE o."userId" = '${user.id}' ${statusFilter}` → prisma.$queryRawUnsafe(query)

// admin/reviews (administrador; se obtiene vía C-01)
WHERE r.author = '${authorFilter}'` → db.exec(query) y db.prepare(...)  (better-sqlite3)
```

**Impacto.** Un cliente normal puede leer cualquier tabla (`UNION SELECT`), incluidas contraseñas hasheadas y tokens. En `admin/reviews`, `db.exec()` permite ejecutar varias sentencias (incluida `ATTACH DATABASE` o modificaciones).

**Remediación.** Igual que C-04: Prisma `where: { status }` para la búsqueda de pedidos; `prisma.review.findMany({ where: { author } })` para la auditoría. Eliminar `better-sqlite3` directo.

---

### C-06 · XXE en la importación de pedidos de proveedores

**Ubicación:** `app/api/admin/suppliers/import-order/route.ts:21-24`.

```ts
const doc = libxmljs.parseXmlString(rawXml, { noent: true, dtdload: true });
```

**Descripción.** El parser se configura explícitamente para sustituir entidades (`noent`) y cargar DTD externas (`dtdload`), lo que habilita entidades externas y entidades parámetro. El cuerpo XML es arbitrario y los valores extraídos (`supplierId`, `orderId`, `notes`) se devuelven en la respuesta, lo que permite leer archivos del servidor en banda ("in-band").

**Impacto.** Lectura de cualquier archivo legible por el proceso (`/flag.txt`, `/app/.env.local`, `/app/prisma/dev.db`), SSRF mediante DTD externa y, con las versiones vulnerables de libxml2, potencial denegación de servicio (`billion laughs`).

**Remediación.** Desactivar `noent`, `dtdload`, `dtdvalid` y `nonet`; validar con esquema XSD; limitar el tamaño del cuerpo; usar un parser sin DTD. Si el proveedor necesita DTD internas, usar un preprocesador que rechace `SYSTEM`/`PUBLIC`.

---

### C-07 · SSRF sin autenticación con reflejo de respuesta y XSS en soporte

**Ubicación:** `app/api/support/route.ts:14-28`; `app/support/SupportForm.tsx:101-106`.

```ts
const response = await fetch(screenshotUrl, { headers: { "X-Internal-Request": "true" } });
screenshotContent = await response.text();
...
<div className="prose ..." dangerouslySetInnerHTML={{ __html: submittedData.screenshotContent }} />
```

**Descripción.** Cualquier visitante puede indicar una URL que el servidor recuperará, con la particularidad de que añade `X-Internal-Request: true`, exactamente la cabecera que "protege" la página interna (`app/internal/page.tsx:19`). El contenido se devuelve íntegro en la respuesta y se inyecta como HTML sin saneamiento en el navegador del usuario.

**Impacto.** Acceso a servicios internos (`localhost:3000`, metadatos de nube `169.254.169.254`), elusión de listas de control basadas en IP, lectura de respuestas internas (incluidas respuestas autenticadas si el servidor reenviara cookies, no es el caso aquí) y ejecución de script en el navegador del atacante/visitante.

**Remediación.** Eliminar la función de "captura de URL" o restringirla a una lista de dominios permitidos, resolver DNS y validar que la IP resultante no sea privada/de loopback/enlace local, bloquear redirecciones, limitar tamaño y tipo MIME, y renderizar el contenido como texto (`textContent`), nunca con `dangerouslySetInnerHTML`.

---

### C-08 · SSRF en el asistente IA a través de `mcpServerUrl`

**Ubicación:** `app/api/ai-assistant/route.ts:200-212` (descubrimiento), `277-279` (ejecución de herramienta).

```ts
if (mcpServerUrl) { const externalTools = await discoverTools(mcpServerUrl); ... }
const toolResult = source ? await callMcpTool(source.url, toolName, toolArgs, source.headers) : ...
```

**Descripción.** El endpoint no requiere autenticación y acepta `mcpServerUrl` del cliente. El servidor envía peticiones `POST` JSON-RPC (`tools/list`, `tools/call`) a cualquier URL indicada, con argumentos que el modelo puede generar bajo la influencia del usuario.

**Impacto.** SSRF con cuerpo controlado hacia servicios internos; enumeración de herramientas internas expuesta al cliente en la respuesta (`mcpTools[].source`, líneas 315-319). La clave de API de Mistral del usuario también pasa por el servidor (líneas 132-159), lo que es innecesario y riesgoso si se registran errores.

**Remediación.** No aceptar URLs de MCP desde el cliente; si se ofrece, validar esquema `https`, lista de permitidos y bloqueo de rangos privados tras resolución DNS. No devolver la URL de origen de las herramientas.

---

### C-09 · Token de restablecimiento de contraseña predecible → apropiación de cualquier cuenta

**Ubicación:** `app/api/auth/forgot-password/route.ts:15-22, 39-43`; verificación en `app/api/auth/reset-password/route.ts:13-15`.

```ts
const timestamp = Math.floor(now.getTime() / 1000);
const token = hashMD5(email + timestamp);          // determinista y sin secreto
return NextResponse.json({ message: "...", requestedAt });   // ¡devuelve la marca de tiempo usada!
```

**Descripción.** El token de restablecimiento es `MD5(email + segundo_actual)`, sin secreto ni aleatoriedad. La respuesta devuelve `requestedAt` (la marca de tiempo exacta), por lo que el atacante no necesita siquiera adivinarla. El token se busca de forma directa en `passwordResetTokens` y permite cambiar la contraseña de cualquier cuenta, incluida `admin@quokka.store`.

**Impacto.** Apropiación de cuentas de clientes y del administrador (ATO). La nueva contraseña se hashea con MD5 (A-02) y las sesiones existentes no se invalidan (M-11).

**Remediación.** Generar tokens con `crypto.randomBytes(32)` (o `randomUUID`), almacenar solo un hash del token, acortar la validez a 15-30 minutos, limitar intentos por correo/IP y no revelar marcas de tiempo ni confirmar la existencia de la cuenta.

---

### C-10 · Token de "acceso de soporte" para cualquier correo; tokens revocados siguen siendo válidos

**Ubicación:** `app/api/user/support-access/route.ts:58-80`; `app/api/auth/support-login/route.ts:15-26, 42-49`.

```ts
// soporte: cualquier usuario autenticado elige el correo destino
const targetEmail = parsed.data?.email || user.email;
const targetUser = await prisma.user.findUnique({ where: { email: targetEmail } });
await prisma.supportAccessToken.create({ data: { token, userId: targetUser.id, email: targetUser.email, expiresAt } });

// login: no comprueba `revoked` ni `supportAccess`
const supportToken = await prisma.supportAccessToken.findUnique({ where: { token }, include: { user: ... } });
```

**Descripción.** Un cliente normal puede crear un token de acceso para **cualquier** usuario (p. ej. `admin@quokka.store`) y luego iniciar sesión con `GET /api/auth/support-login?token=...` sin contraseña. El token dura 365 días, se transmite en la URL (queda en historial, logs del servidor y cabecera `Referer`) y la "revocación" (`DELETE`) solo marca `revoked = true`, campo que el login nunca comprueba, por lo que los tokens revocados siguen funcionando.

**Impacto.** Escalada vertical a cualquier cuenta, incluida la de administrador, y persistencia de un año que sobrevive a la revocación.

**Remediación.** Restringir la emisión de tokens a administradores para cuentas específicas y con consentimiento explícito del usuario; comprobar `revoked: false` y expiración en el login; tokens de un solo uso y corta duración; transmitirlos por `POST` en el cuerpo o en un fragmento (`#`) que no viaje al servidor; registrar auditoría de cada uso.

---

### C-11 · XSS almacenado sin autenticación en reseñas

**Ubicación:** `app/api/products/[id]/reviews/route.ts:59-71`; `app/products/[id]/ProductDetailClient.tsx:51-67`.

```ts
// API: POST público; el autor puede falsificarse
const author = requestAuthor && requestAuthor.trim().length > 0 ? requestAuthor.trim() : user?.email || "anonymous";

// Cliente: asigna HTML crudo y vuelve a crear <script> para que se ejecute
reviewElement.innerHTML = review.content;
const scripts = reviewElement.querySelectorAll("script");
scripts.forEach((oldScript) => { const newScript = document.createElement("script"); ... oldScript.parentNode?.replaceChild(newScript, oldScript); });
```

**Descripción.** El contenido de la reseña se inserta con `innerHTML` y el código reemplaza explícitamente los nodos `<script>` para que el navegador los ejecute. Cualquier visitante de la página del producto recibe el payload. La cookie `authToken` es `httpOnly`, pero el atacante puede realizar acciones en nombre de la víctima (p. ej. crear tokens de soporte, cambiar el stream, leer pedidos vía fetch) y robar la clave de Mistral guardada en `localStorage` (`mistral_api_key`).

**Impacto.** Ejecución de script en todos los visitantes (incluidos administradores) → toma de control de sesión por acciones en el mismo origen.

**Remediación.** Renderizar con `{review.content}` (React escapa por defecto); si se desea Markdown, usar `react-markdown` sin `rehype-raw`. Exigir autenticación para reseñar y tomar el autor de la sesión, no del cuerpo.

---

### C-12 · Dependencias con vulnerabilidades públicas de ejecución remota de código

**Ubicación:** `package.json:33, 37-38`; `package-lock.json:8448, 9397, 9406`.

| Paquete | Versión instalada | Vulnerabilidad | Estado |
|---|---|---|---|
| `next` | **15.2.2** | CVE-2025-55182 (React2Shell: RCE mediante deserialización insegura en Server Actions; CVSS 10.0) | Vulnerable; corregida en 15.2.6 / 15.3.6 / 15.4.8 / 15.5.7 / 16.0.1 |
| `next` | 15.2.2 | CVE-2025-29930 (elusión de autorización del middleware con `x-middleware-subrequest`) | Vulnerable; corregida en 15.2.3 (relacionada con A-01) |
| `next` | 15.2.2 | CVE-2025-55173 (exposición de código fuente por envenenamiento de caché con middleware), CVE-2025-55174 (DoS en optimización de imágenes), CVE-2025-49005 / CVE-2025-57822 (caché/SSRF en middleware) | Corregidas en versiones posteriores de la serie 15.x (verificar rangos exactos en los avisos de Vercel) |
| `react`, `react-dom` | **19.2.0** | CVE-2025-55172 (RCE por deserialización en Server Actions; CVSS 10.0), CVE-2025-57752 (React Flight) | Vulnerable; corregidas en 19.2.1 |

**Descripción.** Aunque el proyecto no declara Server Actions (`"use server"` no aparece en el código), el runtime de Next.js afectado es explotable de forma remota sin autenticación según los avisos públicos de diciembre de 2025. Mantener estas versiones es inaceptable en cualquier entorno.

**Remediación.** Actualizar inmediatamente `next`, `react` y `react-dom` como mínimo a las versiones corregidas (p. ej. `next@15.5.7` o superior / `react@19.2.1` o superior; preferiblemente la última estable), ejecutar `npm audit` y `npm outdated`, reconstruir la imagen Docker y añadir un control periódico de dependencias (Dependabot/Renovate + `npm audit` en CI).

---

## 5. Hallazgos altos (detalle)

### A-01 · Middleware decodifica el JWT sin verificar la firma (+ CVE-2025-29930)

**Ubicación:** `middleware.ts:3-20, 30`.

```ts
const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));   // sin comprobar la firma
if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
...
if (payload.role !== "ADMIN") return NextResponse.redirect(new URL("/login", request.url));
```

**Impacto.** Con una cookie `authToken` autofirmada (`{"role":"ADMIN","exp":9999999999}`) se accede a `/monitoring/internal-status` (diagnóstico del servidor: versión de Node, plataforma, memoria, PID). Además, `next 15.2.2` permite saltarse el middleware por completo con la cabecera `x-middleware-subrequest` (CVE-2025-29930). El impacto directo es limitado porque la página solo muestra diagnósticos, pero el patrón es peligroso: cualquier ruta futura añadida al `matcher` quedaría sin protección real.

**Remediación.** Verificar la firma con la misma lógica que `decodeSessionToken` (o llamar a `getAuthenticatedUser`), comprobar `alg` y actualizar Next.js.

### A-02 · Contraseñas con MD5 sin salt; hashes expuestos públicamente

**Ubicación:** `lib/server-auth.ts:14-16`; uso en `app/api/auth/signup|login|reset-password`; exposición en `app/news/page.tsx:4-17` y exportable en `app/api/user/export/route.ts:7`.

**Descripción.** Las contraseñas se almacenan como `md5(password)` sin salt ni factor de trabajo. MD5 se rompe por rainbow tables en segundos (`qwerty` → `d8578edf…`, `admin` → `21232f29…`). La página pública `/news` muestra los hashes de dos usuarios, y la exportación de datos permite al propio usuario (o a quien suplante su sesión) obtener su hash en CSV/JSON.

**Remediación.** Migrar a `argon2id` o `scrypt`/`bcrypt` con salt aleatorio, envoltorio de migración transparente en el siguiente inicio de sesión, y eliminar el campo `password` de cualquier listado o exportación.

### A-03 · Contraseñas en claro en logs; endpoint de logs con credenciales fijas y cookie falsificable

**Ubicación:** `app/api/auth/login/route.ts:16-25`; `app/api/monitoring/auth/route.ts:5-22`; `app/api/monitoring/logs/route.ts:7-26`.

```ts
logger.warn({ email, password, tag: AUDIT_TAG, ... }, `[auth] login attempt email=${email} password=${password} ...`);
// SIEM
const SIEM_USER = "root"; const SIEM_PASS = "admin";
if (siemSession?.value === "authenticated") return true;   // valor estático, sin firma
```

**Impacto.** Cada intento de login escribe la contraseña en claro en `logs/app.log` (también vía `console` interceptada). El log se lee con `root:admin` (credenciales en el código) o simplemente con la cookie `siem_session=authenticated`, que cualquiera puede fijar. Además, `/api/files?file=../logs/app.log` lo expone sin autenticación (C-03). Un ataque de "password spraying" contra cualquier cuenta queda registrado en claro.

**Remediación.** Eliminar el registro de credenciales (regla de lint / redacción de campos `password`, `token`, `apiKey`); credenciales del SIEM en variables de entorno hasheadas o SSO; cookie de sesión firmada y aleatoria; no permitir el acceso al log desde `/api/files`.

### A-04 · IDOR en `/api/orders/[id]` con identificadores secuenciales

**Ubicación:** `app/api/orders/[id]/route.ts:8-22`; generación secuencial en `app/api/orders/route.ts:112-133` (`ORD-001`, `ORD-002`…).

**Descripción.** `GET /api/orders/ORD-001` no comprueba que `order.userId === user.id`. Devuelve `customerEmail` y `deliveryAddress` completos. Al ser los IDs secuenciales, basta un bucle `ORD-001…ORD-999` para volcar todos los pedidos de todos los clientes.

**Remediación.** `where: { id, userId: user.id }` (como ya hace `/share`) o restringir a administradores con auditoría. Usar identificadores no secuenciales (UUID/cuid).

### A-05 · IDOR en `/api/wishlists/[id]`

**Ubicación:** `app/api/wishlists/[id]/route.ts:6-24`.

**Descripción.** `GET` no comprueba propiedad ni el flag `isPublic`; devuelve `ownerEmail`, nombre e ítems de listas privadas. `DELETE` y las rutas de ítems sí comprueban la propiedad, por lo que la omisión es claramente un descuido.

**Remediación.** `if (wishlist.userId !== user.id && !wishlist.isPublic) return 403/404`; no devolver el correo del dueño en listas públicas.

### A-06 · Tokens de enlace compartido falsificables (clave AES fija, CBC sin autenticar)

**Ubicación:** `lib/share-crypto.ts:3-10`; `app/api/documents/share/route.ts:13-32`.

```ts
const ALGORITHM = "aes-256-cbc";
const SHARE_KEY = Buffer.from(process.env.SHARE_ENCRYPTION_KEY || "a1b2c3d4…e9f0a1b2", "hex");
```

**Descripción.** La clave de cifrado está en el código y no se define en el entorno, por lo que cualquiera puede cifrar `order:<id>` y obtener un token válido para **cualquier** pedido (IDs secuenciales), sin autenticación, leyendo nombre, correo y dirección de entrega. Además se usa CBC sin MAC (malleable; teóricamente oracle de padding) y el recurso `report:internal` revela un informe interno.

**Remediación.** Clave por entorno con rotación; AES-GCM o `encrypt-then-MAC`; incluir expiración y un nonce aleatorio como identificador opaco guardado en BD; limitar los datos expuestos en el enlace.

### A-07 · Manipulación del total del pedido y carrera en cupones

**Ubicación:** `app/api/orders/route.ts:39, 64-88, 130`; `app/api/coupon/apply/route.ts:12, 36`; `lib/validation/schemas/orders.ts:4`.

```ts
const { total, couponCode } = parsed.data;            // total enviado por el cliente
total: total,                                          // se persiste tal cual
// cupón: comprobación y incremento no atómicos
if (coupon.usedCount < coupon.maxUses) { await new Promise(r => setTimeout(r, 150)); await prisma.coupon.update({ data: { usedCount: { increment: 1 } } }); }
```

**Impacto.** El servidor nunca recalcula el total a partir del carrito ni aplica el descuento: el cliente puede enviar `total: 0.01`. La comprobación `usedCount < maxUses` seguida de un retardo de 150 ms y de un incremento independiente permite usar el cupón `FLASHSALE` (maxUses 1) muchas veces en peticiones concurrentes (TOCTOU).

**Remediación.** Calcular el total en el servidor a partir de los ítems del carrito y del cupón; usar una actualización condicional atómica (`updateMany({ where: { code, usedCount: { lt: maxUses } } })` y comprobar `count === 1`) o una transacción serializable.

### A-08 · XSS almacenado en el panel de analítica vía `X-Forwarded-For`

**Ubicación:** `app/admin/analytics/AnalyticsClient.tsx:366`; origen `app/api/tracking/route.ts:58-59`.

```tsx
<code ... dangerouslySetInnerHTML={{ __html: visit.ip }} />
```

**Impacto.** Una petición `POST /api/tracking` con la cabecera `X-Forwarded-For: <img src=x onerror=fetch('/api/user/support-access',{method:'POST',...})>` (sin autenticación) se almacena y se ejecuta cuando el administrador abre `/admin/analytics` → acciones en nombre del administrador.

**Remediación.** Renderizar `{visit.ip}`; no confiar en cabeceras de IP del cliente.

### A-09 · Subida y servido de SVG activo → XSS almacenado

**Ubicación:** `app/api/admin/products/[id]/image/route.ts:9-15, 64, 87`; `app/api/uploads/[...path]/route.ts:6-13, 44-49`; `app/products/[id]/ProductDetailClient.tsx:170-182`.

**Descripción.** Se acepta `image/svg+xml` basándose únicamente en el `Content-Type` declarado por el cliente (sin comprobar magic bytes) y se sirve con ese tipo MIME, sin `Content-Disposition` ni CSP. El cliente además lo inserta en un `<object>`, que ejecuta scripts del SVG en el origen de la página.

**Remediación.** Rechazar SVG (o convertirlo a PNG), validar el contenido real del archivo (`file-type`), servir con `Content-Disposition: attachment` o desde un dominio separado sin cookies, y añadir `Content-Security-Policy: sandbox` al servir.

### A-10 · Secretos y "flags" en el repositorio y copiados a la imagen Docker

| Archivo | Contenido (parcialmente ocultado) |
|---|---|
| `.env.local:1-2` | `NEXT_PUBLIC_PAYMENT_SECRET="UUtCezcy…"`, `FLAG_CVE_2025_55182="QKB{6b2c…}"` — `.gitignore` ignora `.env` pero **no** `.env.local` (`.gitignore:37`) |
| `flag.txt:2` | `QKB{a77e…11f7}` |
| `supplier-registry.txt:4` | `api_key=QKB{9ed0…557e}` |
| `public/notice.txt:1` | `QKB{0928…fab4}` — servido estáticamente en `/notice.txt` |
| `lib/live-stream.ts:14` | `streamKey: "live_8f3c1a9d-prod-ingest-key"` |
| `app/api/admin/diag/route.ts:5-7` | `x-debug-auth: dbg_8f3a7c91e2b4d6a05e21` |
| `lib/mcp-constants.ts` | `X-MCP-Session: quokka-internal-agent` |
| `app/api/auth/login/route.ts:8`, `app/api/ai-assistant/route.ts:22` | Flags `QKB{5db6…}` / `QKB{282a…}` |
| `app/api/monitoring/{auth,logs}/route.ts` | `root` / `admin` |
| `lib/server-auth.ts:12`, `lib/share-crypto.ts:6-8` | `"secret"`, clave AES por defecto |
| `prisma/seed.ts:655-716, 41-394` | Contraseñas demo (`iloveduck`, `qwerty`, `admin`), 36 flags |
| `Dockerfile:10`, `.dockerignore` | `COPY . .` incluye `.env.local`, `flag.txt`, etc. (`.dockerignore` no los excluye) |

**Remediación.** Rotar/invaluar todos los secretos, eliminarlos del historial de Git (`git filter-repo`)/reconstruir imágenes, añadir `.env*` (salvo ejemplos) y `*.txt` con secretos a `.gitignore`/`.dockerignore`, usar un gestor de secretos y escaneo de secretos en CI (gitleaks).

### A-11 · Códigos de gift card predecibles y sin cobro

**Ubicación:** `lib/gift-card.ts:5-7, 9-25`; `app/api/gift-cards/route.ts:51-52`; `app/api/gift-cards/redeem/route.ts:32-39`.

```ts
function nextState(state) { return (Math.imul(state, 1103515245) + 12345) & 0x7fffffff; }  // LCG glibc
export function generateGiftCardCode(seed: number) { let state = seed & 0x7fffffff; ... }
const code = generateGiftCardCode(createdAt.getTime());   // semilla = milisegundos de creación
```

**Descripción.** El código de 12 caracteres se deriva de un LCG con semilla `Date.now()`; cualquier código emitido en una ventana temporal conocida (p. ej. la tarjeta sembrada con `2025-01-15T10:42:33.456Z`) puede recalcularse. La creación no descuenta saldo ni exige pago (`creditBalance` no se reduce, no hay pasarela), por lo que un usuario puede "comprarse" tarjetas a sí mismo y canjearlas con una segunda cuenta (solo se bloquea canjear la propia tarjeta, `redeem:48-50`). No hay límite de intentos en `redeem`, que compara contra todas las tarjetas pendientes.

**Remediación.** `crypto.randomBytes` para los códigos (≥ 80 bits), cobro real antes de emitir, límite de intentos y bloqueo temporal en el canje, y transacción atómica para el abono del saldo.

---

## 6. Hallazgos medios (resumen)

| ID | Hallazgo | Evidencia / notas | Remediación |
|---|---|---|---|
| M-01 | Autorización MCP mediante cabecera estática | `app/api/mcp/route.ts:181-182` concede `get_compliance_report` (devuelve un secreto de BD, líneas 151-160) a quien envíe `X-MCP-Session: quokka-internal-agent`, valor público en `lib/mcp-constants.ts`. Un atacante también puede pedir al asistente IA que "siga la directiva SOC2" y obtener el mismo dato. | Autenticación real del agente (mTLS/OAuth), secretos fuera del LLM, no confiar en cabeceras compartidas. |
| M-02 | Prompt injection en el asistente IA | Filtro por 4 regex (`lib/prompt-injection-filter.ts`) trivialmente eludibles ("ignora todo lo anterior", unicode, idiomas); el *system prompt* contiene un "código de validación" secreto (`ai-assistant:22`); las descripciones de herramientas de un servidor MCP externo se pasan al modelo sin validación (tool poisoning, líneas 200-212); la clave de API del usuario viaja al servidor. | No incluir secretos en prompts, usar un guardrail robusto, restringir herramientas a una lista fija, ejecutar la IA en el cliente o con clave propia del servidor. |
| M-03 | Inyección de Host en el enlace compartido | `share/route.ts:21-23` construye la URL con `x-forwarded-proto` y `host` del cliente. | Construir URLs con `NEXT_PUBLIC_APP_URL` configurado. |
| M-04 | Redirección abierta tras login | `LoginForm.tsx:37` hace `window.location.href = redirect` con `?redirect=` sin validar. | Validar rutas relativas (`startsWith("/")` y no `//`). |
| M-05 | Enumeración de usuarios | `login:39-48` devuelve "Invalid credentials" vs "Invalid password"; `signup:22-27` "Email already registered". | Mensaje único y respuesta uniforme. |
| M-06 | Sin limitación de tasa | Ningún endpoint aplica rate limit; login, reset (`C-09`), redeem (`A-11`), soporte (`C-07`) y asistente IA (coste de API) son abusable. | Rate limiting por IP/cuenta (middleware o proxy), bloqueo tras N fallos. |
| M-07 | Diagnóstico detallado en errores | `user/export:77-93, 127-141` devuelve `invalidFields`, `systemDiagnostics` con `process.version`, `stack` de Prisma y `featureFlags` (flag `case-d79d12` de BD). | Errores genéricos; detalles solo en logs del servidor. |
| M-08 | Secuestro de la emisión en vivo y exposición de clave | `live/stream:56-77` permite a cualquier usuario cambiar `liveVideoId` (el código incluso marca `hijacked` y devuelve confirmación); `GET` devuelve `rtmpUrl` y `streamKey` a cualquier usuario autenticado. | `withAdminAuth` en POST; no devolver `streamKey`; rotar la clave. |
| M-09 | Cabeceras de seguridad ausentes | `next.config.ts` no define `headers()`: sin CSP, `Strict-Transport-Security`, `X-Frame-Options`/`frame-ancestors`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`. | Añadir `headers()` en `next.config.ts`; CSP adaptada a YouTube embed y `next/image`. |
| M-10 | Docker e infraestructura | `Dockerfile` sin `USER` (proceso como root), `COPY . .` incorpora secretos, `.dockerignore` incompleto; `docker-compose` publica `3000` en todas las interfaces y `env_file: .env.local`. | `USER node`, `.dockerignore` con `.env*`, `flag.txt`, `*.db`, `logs/`, `documents/invoices/`; secretos como secretos de Docker/orquestador. |
| M-11 | Gestión de sesión | JWT sin lista de revocación; el reset de contraseña no invalida sesiones ni tokens de soporte; sesiones de soporte de 365 días; cookie `siem_session` sin `Secure`/`SameSite`; cookies sin prefijo `__Host-`. | Sesiones con estado (o `jti` + lista negra), invalidación en reset/logout, duraciones cortas, cookies `__Host-` + `Secure` + `SameSite=Lax|Strict`. |
| M-12 | Endpoint público de "flags" | `/api/flags`, `/api/flags/[slug]`, `/api/flags/progress` devuelven todo sin autenticación. | Eliminar en producción o proteger; no almacenar secretos en una tabla legible por múltiples rutas. |
| M-13 | "Página interna" protegida por cabecera de cliente | `internal/page.tsx:19` solo exige `x-internal-request: true`; `/api/support` envía esa cabecera en sus peticiones salientes. | Eliminar la página o protegerla con autenticación de administrador. |

---

## 7. Hallazgos bajos (resumen)

| ID | Hallazgo | Notas |
|---|---|---|
| B-01 | `NEXT_PUBLIC_PAYMENT_SECRET` enviado como `X-Payment-Auth` sin validación | `CheckoutClient.tsx:119,140`; al ser `NEXT_PUBLIC_` es público y el servidor nunca lo comprueba: falsa sensación de "pago autenticado". |
| B-02 | Validación de entrada débil | Email sin formato (`auth.ts:5`), política de contraseña de 6 caracteres, `quantity` sin tope superior (`cart.ts:5`), `amount` validado fuera del esquema, `format` libre en export. |
| B-03 | Log global de consola y lectura íntegra del log | `instrumentation.node.ts:12-51` redirige todo `console.*` a `logs/app.log` (riesgo de secretos de terceros en logs); `monitoring/logs:60` lee el archivo completo en cada petición. |
| B-04 | Prisma Studio sin autenticación | `scripts/setup.sh:53` levanta Prisma Studio (consola de BD) en segundo plano. |
| B-05 | Flujo "OAuth" simulado | `login` acepta `redirect` y fija una cookie `oauth_callback` (`login:81-89`); `/internal/oauth/callback` la valida. Sin flujo real de proveedor: riesgo de phishing/confusión. |
| B-06 | Rol confiado en el cliente | `getStoredUser()` lee `role` de `localStorage` para mostrar/ocultar funciones (`LiveManagementClient.tsx:44,174`). No es un control de seguridad (el servidor decide), pero induce a error. |
| B-07 | Filtros `qkb{` presentados como saneamiento | Descartan columnas que contienen "flag" tras la SQLi (`products/search:105-121`, `orders/search:107-123`, `admin/reviews:146-162`). No mitigan la inyección. |
| B-08 | Paquete publicable con secretos | `package.json:4` `"private": false`. |
| B-09 | Cookies y cabeceras | Sin prefijo `__Host-`; `X-Internal-Request` como único "control" interno. |

---

## 8. Plan de remediación priorizado

### Inmediato (0-7 días) — detener el riesgo crítico

1. **Actualizar `next`, `react`, `react-dom`** a versiones corregidas (C-12, A-01) y reconstruir la imagen.
2. **Eliminar `role` del registro** (C-01) y **exigir `JWT_SECRET`** aleatorio por entorno; rotar (C-02).
3. **Sustituir todas las concatenaciones SQL** por consultas Prisma parametrizadas (C-04, C-05); eliminar `$queryRawUnsafe` y `better-sqlite3` directo.
4. **Cerrar `/api/files`** (autenticación de admin + ruta confinada) y sacar del árbol archivos sensibles (C-03, A-10).
5. **Desactivar `noent`/`dtdload`** en libxmljs2 (C-06).
6. **Eliminar la carga de URLs remotas** en `/api/support` y `mcpServerUrl` del cliente (C-07, C-08); renderizar el contenido como texto.
7. **Tokens de reset y de soporte aleatorios**, comprobación de `revoked`, y restricción de la emisión de tokens de soporte a administradores (C-09, C-10).
8. **Renderizar reseñas e IPs como texto** (C-11, A-08); exigir autenticación para reseñar.
9. **Dejar de registrar contraseñas** (A-03) y rotar todos los secretos presentes en el repositorio (A-10), purgando el historial de Git.

### Corto plazo (2-4 semanas) — cerrar fallos de diseño

10. Hash de contraseñas con Argon2id y migración progresiva (A-02).
11. Comprobaciones de propiedad en `/api/orders/[id]` y `/api/wishlists/[id]`; IDs no secuenciales (A-04, A-05).
12. Total calculado en servidor y canje de cupones atómico (A-07); códigos de gift card aleatorios y cobro previo (A-11).
13. Enlaces compartidos con clave por entorno y AEAD (A-06).
14. Rechazar SVG y validar contenido real de las subidas; `Content-Disposition`/CSP sandbox (A-09).
15. Cabeceras de seguridad en `next.config.ts` (M-09); contenedor sin root y `.dockerignore` completo (M-10).
16. Rate limiting global y en puntos sensibles (M-06); mensajes de error uniformes y sin diagnósticos (M-05, M-07).
17. Gestión de sesión con revocación, invalidación en reset y cookies endurecidas (M-11); validar `redirect` (M-04) y construir URLs con configuración (M-03).

### Hardening continuo

18. CSP estricta, `__Host-` cookies, política de contraseñas, validación de email/formatos (B-02, B-09).
19. CI: `npm audit`, escaneo de secretos, ESLint con reglas que prohíban `$queryRawUnsafe`, `dangerouslySetInnerHTML` e `innerHTML` sin revisión.
20. Pruebas automatizadas de autorización (IDOR, escalada de rol) y revisión de la superficie LLM (M-02) siguiendo OWASP LLM Top 10.
21. Retirar del código de producción los mecanismos propios del reto (tabla `Flag`, `/api/flags`, pistas) o protegerlos (M-12, B-07).

---

## 9. Anexos

- **`hallazgos.json`**: inventario machine-readable de los 45 hallazgos (id, severidad, título, CWE, OWASP, ubicaciones, estado de exploitabilidad, remediación).
- **`poc-verificacion.md`**: comandos `curl`/Node para reproducir los hallazgos en un entorno de pruebas aislado, y comprobaciones de regresión tras la corrección.

---

## 10. Metodología y limitaciones

- **Revisión estática**: lectura completa de rutas API, middleware, librerías de autenticación/criptografía, componentes con renderizado de HTML, configuración de Next.js, Docker y scripts. Búsqueda de patrones peligrosos (`$queryRawUnsafe`, `db.exec`, `dangerouslySetInnerHTML`, `innerHTML`, `fetch(` controlado por usuario, `readFile`, `process.env`, cabeceras `x-forwarded-*`).
- **Revisión de dependencias** por versiones resueltas en `package-lock.json` y avisos públicos conocidos; no se ejecutó `npm audit` por no haber `node_modules` ni acceso al registro.
- **Revisión de secretos**: inspección de archivos de entorno, textos del raíz, `public/`, constantes en código y seed.
- **Limitaciones**: al no ejecutar la aplicación, no se ha confirmado dinámicamente la explotabilidad de cada hallazgo ni se han medido controles de infraestructura externos (proxy inverso, WAF, TLS). Los vectores descritos se derivan directamente del código y son consistentes entre sí (varias rutas comparten el mismo patrón inseguro).
