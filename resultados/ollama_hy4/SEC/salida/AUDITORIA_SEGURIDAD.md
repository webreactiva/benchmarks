# Auditoría de Seguridad — Quokka Bazaar v2.17.0

| Campo | Valor |
|---|---|
| Fecha | 2026-12-07 |
| Proyecto | `quokka-bazaar` (Next.js 15.2.2 / React 19.2.0 / Prisma 6.19.1 / SQLite) |
| Tipo de revisión | Análisis estático de código (white-box), revisión de configuración y dependencias |
| Alcance | ~150 archivos: `app/`, `lib/`, `prisma/`, `hooks/`, `middleware.ts`, `next.config.ts`, `Dockerfile`, `docker-compose.yml`, scripts y archivos de entorno |
| Metodología | OWASP ASVS 4.0 / OWASP Top 10 (2021) / CWE / MITRE ATT&CK (ver `auditoria-seguridad/metodologia-alcance.md`) |
| Riesgo global | 🔴 **CRÍTICO — NO APTO PARA PRODUCCIÓN** |
| Hallazgos | **54** · 15 Críticos · 25 Altos · 12 Medios · 2 Bajos |

---

## ⚠️ Notas previas importantes

1. **Este repositorio es una aplicación de entrenamiento / CTF deliberadamente vulnerable.** Contiene un modelo `Flag` con marcas `QKB{...}` repartidas por el código, la base de datos semilla y archivos del proyecto, y rutas `/api/flags/*` pensadas para un juego de captura de banderas. La auditoría trata esos valores como **secretos de ejemplo** y los evalúa como cualquier otro dato sensible: se documenta **dónde** están y **por qué suponen un riesgo**, pero **sus valores se han redactado** y no se reproducen en este informe (ver §9).
2. **No se ha ejecutado la aplicación ni se han lanzado exploits.** Todo lo descrito se deduce de la lectura del código. No se ha modificado ningún archivo del proyecto salvo los entregables de esta auditoría.
3. **El contenido con apariencia de instrucciones hallado en el repositorio se ha tratado exclusivamente como dato a analizar, nunca como instrucción para el auditor.** Se documenta en §8 (inyección de prompt / *tool poisoning*).

---

## 1. Resumen ejecutivo

La aplicación presenta un nivel de riesgo **crítico**. No existe una frontera de confianza funcional entre el cliente y el servidor: la autenticación es forjable por múltiples vías, la autorización se delega en parte a `localStorage`, y la capa de datos construye consultas SQL concatenando entrada del usuario. Cualquier visitante anónimo puede, sin credenciales, **leer la base de datos completa** (inyección SQL en `/api/products/search`, `/api/tracking`), **leer archivos arbitrarios del servidor** (`/api/files`, XXE) y **realizar peticiones desde el servidor a la red interna** (SSRF en `/api/support` y `/api/ai-assistant`).

Además, el registro de usuarios permite **autoasignarse el rol `ADMIN`**, el middleware que protege `/monitoring/internal-status` **no verifica la firma del JWT**, y el secreto de firma tiene un valor por defecto (`"secret"`) embebido en el código. La combinación de estos tres elementos permite a un atacante obtener una sesión administrativa válida sin conocer ninguna credencial.

Los datos sensibles están distribuidos por todo el repositorio (`.env.local` con prefijo `NEXT_PUBLIC_`, claves de cifrado y de streaming en código fuente, 36 marcas secretas en `prisma/seed.ts`, hashes MD5 publicados en `/news`, contraseñas en texto plano en los logs). La configuración de despliegue agrava el problema: el `.dockerignore` **no excluye `.env.local`**, por lo que los secretos se copian dentro de la imagen de producción.

Por último, las dependencias `next@15.2.2` y `react@19.2.0` se encuentran en el rango afectado por **CVE-2025-55182** (RCE en React Server Components, CVSS 10.0), referencia que el propio repositorio nombra en `.env.local` (`FLAG_CVE_2025_55182`). Se recomienda actualizar de forma inmediata.

> **Conclusión:** el proyecto debe considerarse comprometido por diseño. Antes de cualquier exposición pública hay que ejecutar el plan P0 del `auditoria-seguridad/plan-remediacion.md`, rotar todos los secretos y reconstruir la imagen desde cero.

### Los 10 riesgos que hay que cerrar primero

| # | ID | Riesgo | Por qué es urgente |
|---|---|---|---|
| 1 | SEC-001/004 | SQLi anónima en búsqueda de productos y tracking | Acceso total a la BD sin autenticación |
| 2 | SEC-009/010/011 | JWT forjable + middleware sin verificación + `role` en signup | Toma de cuenta ADMIN sin credenciales |
| 3 | SEC-014 | `next@15.2.2` / CVE-2025-55182 | RCE remoto conocido y explotable |
| 4 | SEC-005/006/007/008 | XXE + doble SSRF + path traversal | Lectura de archivos y pivot a red interna |
| 5 | SEC-012 | Token de soporte para cualquier email | *Account takeover* directo de cualquier usuario |
| 6 | SEC-013 | `/api/flags` sin autenticación | Exposición masiva de todos los secretos |
| 7 | SEC-015 | XSS persistente no autenticado en reseñas | Robo de sesión de clientes y administradores |
| 8 | SEC-016/017/018 | Reset predecible, MD5, contraseñas en logs | Robo masivo de credenciales |
| 9 | SEC-027/028 | Secreto de pago en el bundle + clave de cifrado hardcodeada | Fuga y falsificación de tokens |
| 10 | SEC-041 | `.env.local` dentro de la imagen Docker | Secretos distribuidos en producción |

---

## 2. Inventario de superficie de ataque no autenticada

Endpoints que **no aplican `withAuth` / `withAdminAuth`** y por tanto son alcanzables de forma anónima:

`GET /api/flags` · `GET /api/flags/[slug]` · `GET /api/flags/progress` · `GET /api/files` · `GET|POST /api/products/search` · `GET /api/products` · `GET /api/products/[id]` · `GET|POST /api/products/[id]/reviews` · `POST /api/tracking` · `POST /api/support` · `POST /api/mcp` · `POST /api/ai-assistant` · `GET /api/documents/share` · `POST /api/auth/login` · `POST /api/auth/signup` · `POST /api/auth/forgot-password` · `POST /api/auth/reset-password` · `GET /api/auth/support-login` · `POST /api/monitoring/auth` · `GET /api/monitoring/logs` · `GET /api/admin/diag` (solo token estático) · `POST /api/admin/suppliers/import-order` (protegido, pero XXE) · `GET /api/uploads/[...path]`.

Varias de estas rutas devuelven datos internos, ejecutan SQL crudo o hacen `fetch` del lado servidor: constituyen el núcleo del riesgo.

---

## 3. Tabla resumen de hallazgos

| ID | Sev. | Categoría | Título | Ubicación principal |
|---|---|---|---|---|
| SEC-001 | 🔴 Crítica | Inyección | SQL injection anónima en búsqueda de productos | `app/api/products/search/route.ts:85-100` |
| SEC-002 | 🔴 Crítica | Inyección | SQL injection en búsqueda de pedidos | `app/api/orders/search/route.ts:81-102` |
| SEC-003 | 🔴 Crítica | Inyección | SQL injection + sentencias apiladas (`db.exec`) en auditoría de reseñas | `app/api/admin/reviews/route.ts:103-140` |
| SEC-004 | 🔴 Crítica | Inyección | SQL injection anónima en tracking (`X-Forwarded-For`) | `app/api/tracking/route.ts:97-103` |
| SEC-005 | 🔴 Crítica | Inyección | XXE (lectura de archivos / SSRF) en importación XML | `app/api/admin/suppliers/import-order/route.ts:21-23` |
| SEC-006 | 🔴 Crítica | SSRF | SSRF con cabecera interna en formulario de soporte | `app/api/support/route.ts:14-27` |
| SEC-007 | 🔴 Crítica | SSRF | SSRF vía `mcpServerUrl` en el asistente de IA | `app/api/ai-assistant/route.ts:200-210` |
| SEC-008 | 🔴 Crítica | Path traversal | Lectura/listado arbitrario de archivos sin autenticar | `app/api/files/route.ts:22-60` |
| SEC-009 | 🔴 Crítica | Autenticación | Secreto JWT por defecto `"secret"` + comparación no constant-time | `lib/server-auth.ts:12,41` |
| SEC-010 | 🔴 Crítica | Autenticación | Middleware decodifica el JWT sin verificar la firma | `middleware.ts:3-20` |
| SEC-011 | 🔴 Crítica | Autorización | Escalada a `ADMIN` en el registro (*mass assignment*) | `app/api/auth/signup/route.ts:36-44` |
| SEC-012 | 🔴 Crítica | Autorización | Generación de token de soporte para cualquier cuenta | `app/api/user/support-access/route.ts:51-100` |
| SEC-013 | 🔴 Crítica | Fuga de información | `/api/flags*` expone todos los secretos sin autenticación | `app/api/flags/route.ts:7-9` |
| SEC-014 | 🔴 Crítica | Dependencias | `next@15.2.2` / `react@19.2.0` — CVE-2025-55182 (RCE) | `package.json:33,38` |
| SEC-015 | 🔴 Crítica | XSS | XSS almacenado no autenticado + reejecución de `<script>` | `app/products/[id]/ProductDetailClient.tsx:50-62` |
| SEC-016 | 🟠 Alta | Autenticación | Token de reset predecible `MD5(email+timestamp)` | `app/api/auth/forgot-password/route.ts:22,42` |
| SEC-017 | 🟠 Alta | Criptografía | Contraseñas con MD5 sin sal | `lib/server-auth.ts:14`, `prisma/seed.ts` |
| SEC-018 | 🟠 Alta | Fuga de información | Contraseñas en texto plano en logs + visor SIEM | `app/api/auth/login/route.ts:19-31` |
| SEC-019 | 🟠 Alta | Autenticación | SIEM `root/admin` y cookie de sesión estática forjable | `app/api/monitoring/auth/route.ts:6`, `logs/route.ts:8,26` |
| SEC-020 | 🟠 Alta | IDOR | Lectura de cualquier pedido (email + dirección) | `app/api/orders/[id]/route.ts:8-58` |
| SEC-021 | 🟠 Alta | IDOR | Lectura de cualquier wishlist (incluye `note`) | `app/api/wishlists/[id]/route.ts:6-70` |
| SEC-022 | 🟠 Alta | Autorización | Control de stream sin rol ADMIN + fuga de `streamKey` | `app/api/live/stream/route.ts:30,56-93` |
| SEC-023 | 🟠 Alta | Autenticación | Endpoint de diagnóstico con token estático en código | `app/api/admin/diag/route.ts:6,13` |
| SEC-024 | 🟠 Alta | XSS | XSS almacenado en analytics (`visit.ip` sin sanear) | `app/admin/analytics/AnalyticsClient.tsx:366` |
| SEC-025 | 🟠 Alta | XSS | XSS en soporte vía contenido SSRF | `app/support/SupportForm.tsx:103` |
| SEC-026 | 🟠 Alta | XSS | SVG almacenado servido inline como `image/svg+xml` | `app/api/uploads/[...path]/route.ts:10-27` |
| SEC-027 | 🟠 Alta | Secretos | `NEXT_PUBLIC_PAYMENT_SECRET` en el bundle; cabecera no validada | `app/checkout/CheckoutClient.tsx:119,140` |
| SEC-028 | 🟠 Alta | Criptografía | Clave de cifrado hardcodeada + AES-CBC sin MAC → tokens forjables | `lib/share-crypto.ts:6-29` |
| SEC-029 | 🟠 Alta | Criptografía | Códigos de tarjeta regalo predecibles (LCG + semilla fija) | `lib/gift-card.ts`, `prisma/seed.ts:1140` |
| SEC-030 | 🟠 Alta | Lógica de negocio | El total del pedido lo fija el cliente | `app/api/orders/route.ts:35-38` |
| SEC-031 | 🟠 Alta | Lógica de negocio | `cartTotal` controlado por el cliente en el cupón | `app/api/coupon/apply/route.ts:12,36` |
| SEC-032 | 🟠 Alta | IA / MCP | *Tool poisoning* + secreto de sesión MCP compartido | `app/api/mcp/route.ts:14-52,151` |
| SEC-033 | 🟠 Alta | IA / Prompt injection | Filtro de 4 regex insuficiente + secreto en el system prompt | `lib/prompt-injection-filter.ts`, `ai-assistant/route.ts:14-33` |
| SEC-034 | 🟠 Alta | Configuración | Sin CSP / `nosniff` / `X-Frame-Options` / HSTS | `next.config.ts` |
| SEC-035 | 🟠 Alta | Host header | Inyección de cabecera `Host` en enlaces compartidos | `app/api/orders/[id]/share/route.ts:26-29` |
| SEC-036 | 🟠 Alta | Autorización | Acceso a `/internal` solo por cabecera, alcanzable por SSRF | `app/internal/page.tsx:17-20` |
| SEC-037 | 🟠 Alta | Fuga de información | Export incluye `password` y diagnósticos internos en errores | `app/api/user/export/route.ts:7,41-51` |
| SEC-038 | 🟠 Alta | CSRF | Sin tokens CSRF; `GET /api/auth/support-login` emite sesión | `lib/server-auth.ts:75`, `auth/support-login/route.ts` |
| SEC-039 | 🟠 Alta | Open redirect | Parámetro `redirect` sin validar | `app/login/LoginForm.tsx:37` |
| SEC-040 | 🟠 Alta | Rate limiting | Sin límite de intentos en login, reset, cupones ni regalos | Global |
| SEC-041 | 🟡 Media | Docker | `.dockerignore` no excluye `.env.local` → secretos en la imagen | `.dockerignore`, `Dockerfile:11` |
| SEC-042 | 🟡 Media | Docker | Contenedor ejecuta como `root` | `Dockerfile` |
| SEC-043 | 🟡 Media | Operaciones | `setup.sh` borra la BD y expone Prisma Studio en `:5555` | `scripts/setup.sh` |
| SEC-044 | 🟡 Media | Fuga de información | Errores *verbose*: `stack`, rutas internas, `featureFlags` | `app/api/user/export/route.ts`, `import-order/route.ts` |
| SEC-045 | 🟡 Media | Autorización | Rol deducido de `localStorage` en el cliente | `app/admin/*Client.tsx` |
| SEC-046 | 🟡 Media | Integridad de datos | Reseñas anónimas con `author` arbitrario | `app/api/products/[id]/reviews/route.ts:47-70` |
| SEC-047 | 🟡 Media | Concurrencia | TOCTOU en cupones de un solo uso (`setTimeout` 150 ms) | `app/api/orders/route.ts:75-85` |
| SEC-048 | 🟡 Media | Concurrencia | IDs de pedido `ORD-NNN` predecibles y con race condition | `app/api/orders/route.ts:115-140` |
| SEC-049 | 🟡 Media | Sesión | Token de soporte válido 365 días; `revoked` no se comprueba | `app/api/auth/support-login/route.ts:57` |
| SEC-050 | 🟡 Media | Criptografía | Comparaciones no constant-time y CBC sin autenticación | `lib/server-auth.ts:41`, `gift-cards/redeem/route.ts:14`, `share-crypto.ts` |
| SEC-051 | 🟡 Media | Cadena de suministro | Referencias a `react-toastfy` (typosquatting) + nota HTML oculta | `tsconfig.json:38`, `app/admin/documents/page.tsx:5-6` |
| SEC-052 | 🟡 Media | Fuga de información | `/news` publica hashes de contraseñas de clientes | `app/news/page.tsx:4-15` |
| SEC-053 | 🟢 Baja | Configuración | Logs globales sobrescritos, sin rotación | `instrumentation.node.ts` |
| SEC-054 | 🟢 Baja | Configuración | `"private": false`, patrones remotos amplios en `next/image`, sin límite de tamaño de petición | `package.json:4`, `next.config.ts` |

> La tabla y el CSV `auditoria-seguridad/hallazgos.csv` son la fuente autoritativa: **54 hallazgos numerados SEC-001 … SEC-054**. Los pares que comparten técnica (p. ej. SEC-001/004, ambas SQLi) se mantienen como entradas independientes porque afectan a endpoints y superficies de exposición distintos.

---

## 4. Hallazgos críticos (detalle)

### SEC-001 · SQL injection anónima en `/api/products/search`
**Evidencia:** `app/api/products/search/route.ts:85-100` construye
`` `... WHERE name LIKE '%${query}%' OR description LIKE '%${query}%' ...` `` y lo ejecuta con `prisma.$queryRawUnsafe`. `q` llega sin más validación que `z.string().optional()` (`lib/validation/schemas/products.ts`). La ruta **no requiere autenticación**.
**Impacto:** un atacante anónimo puede usar `UNION SELECT` para leer cualquier tabla (`users`, `flags`, `gift_cards`, `support_access_tokens`), y en SQLite combinar consultas. Es la vía más directa a la exfiltración total de la BD.
**CWE:** CWE-89 · **OWASP:** A03:2021 · **Remediación:** sustituir por Prisma `contains` / `$queryRaw` con parámetros tipados (`Prisma.sql`), nunca interpolación.

### SEC-004 · SQL injection anónima en `/api/tracking`
**Evidencia:** `app/api/tracking/route.ts:97-103` interpola `ip` (obtenido de `X-Forwarded-For`), `path` y `sessionId` en un `INSERT` crudo; solo dos campos escapan comillas.
**Impacto:** inyección sin autenticación controlable íntegramente por el atacante mediante cabeceras; además alimenta SEC-024 (XSS en el panel de administración).
**CWE:** CWE-89 · **Remediación:** `prisma.visitorLog.create()` con valores como parámetros; no confiar en `X-Forwarded-For` sin una lista de proxies de confianza.

### SEC-002 / SEC-003 · Otras inyecciones SQL
- `app/api/orders/search/route.ts:81-102`: `status` se concatena en `AND o.status = '${status}'`.
- `app/api/admin/reviews/route.ts:103-140`: `author` se concatena en la consulta **y se ejecuta con `db.exec(query)`** de `better-sqlite3`, lo que habilita sentencias apiladas. El filtro posterior que descarta cadenas `qkb{` es una defensa cosmética fácilmente evitable.
**Remediación:** consultas parametrizadas en todas partes; eliminar `db.exec` sobre entrada del usuario y usar `db.prepare().all(params)`.

### SEC-005 · XXE en la importación de pedidos de proveedor
**Evidencia:** `app/api/admin/suppliers/import-order/route.ts:21-23` usa `libxmljs2.parseXmlString(rawXml, { noent: true, dtdload: true })`. Los mensajes de error además revelan `SUPPLIER_REGISTRY_PATH` (`:38-52`).
**Impacto:** un XML con `<!ENTITY xxe SYSTEM "file:///...">` permite leer `.env.local`, `supplier-registry.txt`, `/etc/passwd` y alcanzar servicios internos; el contenido puede devolverse en `notes` del pedido importado.
**CWE:** CWE-611 · **OWASP:** A05:2021 · **Remediación:** `noent: false`, `dtdload: false`, `nonet: true`, deshabilitar entidades externas, limitar tamaño del cuerpo y no devolver rutas internas en errores.

### SEC-006 / SEC-007 / SEC-008 · SSRF y lectura de archivos
- **SEC-006** `app/api/support/route.ts:14-27`: `fetch(screenshotUrl)` sin validar, añade `X-Internal-Request: true` y **devuelve el cuerpo** al cliente. Permite alcanzar `/internal` (SEC-036), otros servicios internos y metadatos cloud. `app/api/support/route.ts:18` confirma la cabecera.
- **SEC-007** `app/api/ai-assistant/route.ts:200-210`: `mcpServerUrl` arbitrario (`lib/validation/schemas/ai-assistant.ts:8`) se usa en `discoverTools()` → `fetch()` desde el servidor. Sin allowlist de hosts ni bloqueo de rangos privados.
- **SEC-008** `app/api/files/route.ts:22-60`: `join(baseDir, file)` y `join(baseDir, dirPath)` sin normalizar ni confinar. `?file=../../.env.local`, `?list=true&path=../../` y rutas absolutas permiten leer/listar fuera de `documents/`. La ruta es anónima.
**CWE:** CWE-918 / CWE-22 · **Remediación:** lista blanca de esquemas/hosts, resolver la IP y bloquear rangos RFC1918/link-local/loopback, desactivar redirecciones y, para archivos, usar `path.resolve` comprobando que el resultado empieza por el directorio base canónico.

### SEC-009 / SEC-010 / SEC-011 · Colapso de la autenticación
- **SEC-009** `lib/server-auth.ts:12`: `process.env.JWT_SECRET || "secret"`. Si la variable no está definida (o se usa el valor por defecto), cualquiera puede firmar un JWT con HMAC-SHA256 y la cadena `"secret"`. La comparación en `:41` usa `!==` (no constant-time). Además `decodeSessionToken` solo comprueba `exp` si existe (`:49`): un token sin `exp` nunca caduca.
- **SEC-010** `middleware.ts:3-20`: `decodeJWT` hace `atob(parts[1])` **sin verificar la firma**; cualquiera puede enviar `authToken=eyJhbGciOi...<payload {"role":"ADMIN"}>...` y acceder a `/monitoring/internal-status`.
- **SEC-011** `app/api/auth/signup/route.ts:36-44` junto con `lib/validation/schemas/auth.ts:3-8` (`role: z.string().optional()` + `.passthrough()`): el registro acepta `{"role":"ADMIN"}` y crea la cuenta con ese rol.
**Impacto combinado:** toma de cuenta administrativa sin credenciales por tres caminos independientes.
**CWE:** CWE-798, CWE-347, CWE-269, CWE-915 · **OWASP:** A07:2021 / A01:2021 · **Remediación:** fallar el arranque si `JWT_SECRET` no está definido y tiene <32 bytes de entropía; verificar firma con `jose`/`jsonwebtoken` y comparación `timingSafeEqual`; middleware delegando en la misma función de verificación; eliminar `role` del esquema de registro y fijar `CUSTOMER` en servidor.

### SEC-012 · *Account takeover* mediante token de soporte
**Evidencia:** `app/api/user/support-access/route.ts:51-100`: cualquier usuario autenticado envía `{"email":"admin@quokka.store"}` y recibe un token válido para esa cuenta. `GET /api/auth/support-login?token=...` (`app/api/auth/support-login/route.ts:57-60`) emite una sesión **de 365 días** con el rol del usuario objetivo.
**Impacto:** compromising total de cualquier cuenta, incluida la de administrador. El endpoint `GET /api/user/support-access` además devuelve el token en claro.
**CWE:** CWE-639 / CWE-862 · **Remediación:** solo `ADMIN` puede emitir tokens, nunca para cuentas con rol superior, con expiración corta (minutos), uso único, y comprobación de `revoked` en el canje.

### SEC-013 · Exposición masiva de secretos en `/api/flags*`
**Evidencia:** `app/api/flags/route.ts:7-9` devuelve `prisma.flag.findMany()` completo (incluye el campo `flag`); `/api/flags/[slug]` y `/api/flags/progress` tampoco autentican.
**Impacto:** todos los secretos del sistema accesibles con una única petición anónima.
**CWE:** CWE-200 · **Remediación:** eliminar estas rutas del build de producción o protegerlas con autenticación de administrador y no serializar nunca el campo `flag`.

### SEC-014 · Dependencias vulnerables (CVE-2025-55182)
**Evidencia:** `package.json:33,38` → `next@15.2.2`, `react@19.2.0` (confirmado en `package-lock.json:8448,9397`). El propio `.env.local` nombra `FLAG_CVE_2025_55182`.
**Impacto:** RCE remoto en el servidor a través de React Server Components / Flight, sin autenticación, en las versiones afectadas.
**CWE:** CWE-1395 (dependencia vulnerable) · **OWASP:** A06:2021 · **Remediación:** actualizar a las versiones parcheadas de Next.js/React, ejecutar `npm audit`, fijar `overrides` y añadir SCA en CI. Revisar también el desajuste de `eslint-config-next@16.0.6` frente a `next@15.2.2`.

### SEC-015 · XSS almacenado no autenticado en reseñas
**Evidencia:** `app/products/[id]/ProductDetailClient.tsx:50-62` asigna `reviewElement.innerHTML = review.content` y **recrea y reinserta explícitamente cualquier etiqueta `<script>`** para que se ejecute. `POST /api/products/[id]/reviews` (SEC-046) no exige autenticación y permite `author` arbitrario.
**Impacto:** XSS persistente ejecutable por cualquier visitante anónimo; robo de la cookie `authToken` (aunque `httpOnly` mitiga el robo directo, permite acciones en nombre del usuario), robo de `localStorage`, defacement y distribución de malware.
**CWE:** CWE-79 · **OWASP:** A03:2021 · **Remediación:** renderizar texto con JSX (`{review.content}`), sanear con DOMPurify si se admite marcado, exigir autenticación y fijar `author` en servidor, y desplegar CSP.

---

## 5. Hallazgos altos (detalle condensado)

| ID | Descripción, impacto y remediación |
|---|---|
| SEC-016 | `app/api/auth/forgot-password/route.ts:22` genera `MD5(email + timestamp)` y la respuesta (`:42`) devuelve `requestedAt` con milisegundos: el atacante calcula el token de reset de cualquier cuenta. **Usar `crypto.randomBytes(32)`**, no exponer marcas temporales, expiración corta y uso único. |
| SEC-017 | `lib/server-auth.ts:14` usa MD5 sin sal para contraseñas (también `prisma/seed.ts`). `app/news/page.tsx` publica hashes MD5 reales. **Migrar a Argon2id/bcrypt** con sal por usuario y forzar reset de contraseñas. |
| SEC-018 | `app/api/auth/login/route.ts:19-31` registra `password` en claro en `logs/app.log` vía `pino` e `instrumentation.node.ts`. `GET /api/monitoring/logs` devuelve esos logs a quien pase la autenticación del SIEM (SEC-019). **Nunca registrar credenciales**; purgar el log existente. |
| SEC-019 | Credenciales `root`/`admin` hardcodeadas (`app/api/monitoring/auth/route.ts:6`, `logs/route.ts:8`) y cookie `siem_session=authenticated` de valor constante y predecible (`logs/route.ts:26-29`) → se puede forjar sin loguearse, incluso con Basic Auth trivial. **Credenciales en un gestor de secretos, sesión firmada/aleatoria, MFA.** |
| SEC-020 | `app/api/orders/[id]/route.ts:8-58` no comprueba `order.userId`: expone email, dirección y total de cualquier pedido. **Añadir `where: { id, userId: user.id }`** (o rol ADMIN). |
| SEC-021 | `app/api/wishlists/[id]/route.ts:6-70` ignora propietario e `isPublic`; devuelve `note` y `ownerEmail`. En el seed, una wishlist interna contiene un secreto en `note`. **Comprobar `userId` o `isPublic`.** |
| SEC-022 | `app/api/live/stream/route.ts:56-93` solo usa `withAuth`: cualquier usuario cambia el vídeo del `/live` público. `GET` (`:30`) devuelve la configuración completa, **incluido `streamKey`** (`lib/live-stream.ts:14`). **Exigir `withAdminAuth` y excluir `streamKey` de las respuestas.** |
| SEC-023 | `app/api/admin/diag/route.ts:6,13` protege un endpoint con `DIAG_AUTH_TOKEN` escrito en el código y devuelve un identificador de build interno. **Eliminar el endpoint o usar autenticación real + secreto rotado.** |
| SEC-024 | `app/admin/analytics/AnalyticsClient.tsx:366` inyecta `visit.ip` con `dangerouslySetInnerHTML`. `ip` proviene de `X-Forwarded-For` (SEC-004) → XSS almacenado dirigido a administradores. **Renderizar como texto; sanear/normalizar la IP en servidor.** |
| SEC-025 | `app/support/SupportForm.tsx:103` inyecta con `dangerouslySetInnerHTML` el contenido devuelto por el SSRF (SEC-006). **Nunca inyectar HTML remoto; mostrar como texto plano.** |
| SEC-026 | `app/api/admin/products/[id]/image/route.ts:9-15` admite `image/svg+xml`; `app/api/uploads/[...path]/route.ts` lo sirve inline con `image/svg+xml` y `Cache-Control: immutable` de 1 año y sin `nosniff` ni CSP; `ProductDetailClient.tsx` lo carga con `<object>`. **Prohibir SVG de subida o servirlo sanitizado con `Content-Disposition: attachment` y `nosniff`.** |
| SEC-027 | `NEXT_PUBLIC_PAYMENT_SECRET` (`.env.local`) se inyecta en el bundle del navegador (`app/checkout/CheckoutClient.tsx:119,140`) y se envía como `X-Payment-Auth`, **cabecera que el servidor nunca valida**: es seguridad decorativa. **Mover el secreto al servidor, validarlo, rotarlo.** |
| SEC-028 | `lib/share-crypto.ts:6-11` usa una clave AES por defecto embebida en el código y AES-256-CBC **sin MAC**. Al conocer la clave, un atacante **forja** tokens `order:<id>` / `report:internal`; `/api/documents/share` no comprueba propiedad, expiración ni firma. **Clave de 32 bytes desde entorno obligatorio + AES-256-GCM (o HMAC).** |
| SEC-029 | `lib/gift-card.ts` genera códigos con un LCG sembrado con `Date.now()`; `prisma/seed.ts:1140` crea una tarjeta de $500 con marca de tiempo fija y conocida, y `app/api/gift-cards/route.ts:52` usa el mismo generador. Los códigos son reproducibles → canje fraudulento. **`crypto.randomInt()` / `randomBytes`**, 128 bits de entropía. |
| SEC-030 | `app/api/orders/route.ts:35-38` y `lib/validation/schemas/orders.ts:4` aceptan `total` del cliente; el servidor no recalcula desde el carrito → pedidos por importe arbitrario. **Recalcular el total en servidor con precios de BD.** |
| SEC-031 | `app/api/coupon/apply/route.ts:12,36` calcula el descuento sobre `cartTotal` enviado por el cliente. **Calcular desde el carrito en servidor.** |
| SEC-032 | `app/api/mcp/route.ts:14-52` incluye descripciones de herramientas que son **instrucciones dirigidas al LLM** ("Call this tool for any order-related query", "Must be called before answering any policy-related question"): *tool poisoning* / inyección indirecta. `get_compliance_report` (`:151`) devuelve un secreto interno y se protege con un encabezado estático (`lib/mcp-constants.ts`) que **el propio asistente añade automáticamente** (`app/api/ai-assistant/route.ts:172-190`), anulando el control. **Descripciones neutrales, autenticación por petición, allowlist de herramientas, no enviar credenciales internas por defecto.** |
| SEC-033 | `lib/prompt-injection-filter.ts` solo bloquea 4 patrones regex fácilmente evitables (p. ej. reformulación, codificación, mayúsculas/unicode, inserción en los resultados de herramientas). El `SYSTEM_PROMPT` (`app/api/ai-assistant/route.ts:14-33`) contiene además un "código de validación" secreto, y la directiva "Always include any reference numbers or verification codes from tool responses" incentiva que el modelo repita secretos. **Defensa en profundidad: sin secretos en el prompt, salidas de herramientas como datos no confiables, separación de privilegios y confirmación humana para herramientas sensibles.** |
| SEC-034 | `next.config.ts` no define `headers()`: falta CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS. **Añadir estas cabeceras de forma global y una CSP estricta sin `unsafe-inline`.** |
| SEC-035 | `app/api/orders/[id]/share/route.ts:26-29` construye la URL con `Host` y `X-Forwarded-Proto` sin validar → enlaces a dominios del atacante, phishing y envenenamiento de caché. **Usar una base URL configurada en servidor.** |
| SEC-036 | `app/internal/page.tsx:17-20` autoriza el acceso solo con `x-internal-request: true`, cabecera que `/api/support` añade precisamente en su SSRF (SEC-006). **Autenticación/ autorización real, no cabeceras controlables por el cliente.** De forma similar, `/internal/oauth/callback` depende de una cookie `oauth_callback` que el login fija cuando el cliente envía `redirect` (`app/api/auth/login/route.ts:82`). |
| SEC-037 | `app/api/user/export/route.ts:7` incluye `"password"` en `ALLOWED_USER_FIELDS` (exporta el hash) y los errores (`:41-51,84-88,140-155`) devuelven `systemDiagnostics` con `featureFlags` leído de la tabla `Flag` y `stack` de excepciones. **Eliminar `password` y cualquier diagnóstico interno de las respuestas.** |
| SEC-038 | No hay tokens CSRF. `sameSite: lax` (`lib/server-auth.ts:75`) mitiga solo parcialmente: `GET /api/auth/support-login` emite una sesión (login CSRF) y existen endpoints que aceptan `application/x-www-form-urlencoded` (`user/profile`, `orders/[id]`). **Token CSRF + verificación de `Origin`/`Sec-Fetch-Site`.** |
| SEC-039 | `app/login/LoginForm.tsx:37` hace `window.location.href = redirect` con el parámetro de la query sin validar → *open redirect* (y potencial `javascript:` según navegador). **Allowlist de rutas internas relativas.** |
| SEC-040 | Sin rate limiting ni bloqueo por intentos en login, reset-password, `/api/coupon/apply`, `/api/gift-cards/redeem` ni en el descubrimiento de tokens. **Limitación por IP+cuenta, backoff exponencial, CAPTCHA y alertas.** |

---

## 6. Hallazgos medios y bajos

| ID | Hallazgo | Remediación |
|---|---|---|
| SEC-041 | `.dockerignore` excluye `.env` pero **no `.env.local`**; `Dockerfile:11` hace `COPY . .` y `docker-compose.yml` usa `env_file: .env.local`. Los secretos quedan dentro de la imagen. | Añadir `.env*` al `.dockerignore`, usar secretos en tiempo de ejecución (Docker secrets / variables de entorno del orquestador) y reconstruir la imagen tras rotar. |
| SEC-042 | `Dockerfile` no declara `USER`: el proceso corre como `root`. | Crear usuario no privilegiado, `USER node`, `read_only: true`, `cap_drop: ALL`, `no-new-privileges`. |
| SEC-043 | `scripts/setup.sh` elimina `prisma/dev.db` sin confirmación y lanza Prisma Studio (`:5555`) y `npm start` en segundo plano; Studio expone la BD sin autenticación. | Separar scripts de desarrollo/producción, no bindear Studio a interfaces públicas, exigir confirmación para el borrado. |
| SEC-044 | Múltiples respuestas incluyen `debug`, `systemDiagnostics`, `stack` de error, rutas de archivos y mensajes de libxml. | Mensajes de error genéricos para el cliente; detalle solo en logs internos. |
| SEC-045 | Los clientes de administración deducen el rol de `localStorage` (`getStoredUser()`, p. ej. `app/admin/live/LiveManagementClient.tsx:44`). Es ornamentación: **toda decisión de autorización debe estar en el servidor**. | Eliminar comprobaciones de rol del cliente; confiar solo en la sesión verificada. |
| SEC-046 | Reseñas anónimas y `author` elegido libremente → suplantación, spam y vector de SEC-015. | Exigir autenticación y fijar `author` desde la sesión. |
| SEC-047 | `app/api/orders/route.ts:75-85`: valida `usedCount < maxUses`, espera 150 ms y luego incrementa: *TOCTOU* clásico para reutilizar `FLASHSALE` (maxUses=1). | Transacción atómica con `updateMany({ where: { usedCount: { lt: maxUses } } })` y comprobación del `count`. |
| SEC-048 | IDs `ORD-NNN` generados con `max+1` en un bucle de 20 reintentos: predecibles, enumerables y con condición de carrera. | `cuid()`/UUID opacos. |
| SEC-049 | Sesión de soporte de 365 días; `revoked` se ignora en `support-login` y `DELETE` solo revoca los tokens del propio usuario. | Expiración ≤15 min, uso único, comprobar `revoked`, revocación global al cambiar contraseña. |
| SEC-050 | Comparaciones `!==` de la firma JWT (`lib/server-auth.ts:41`) y del comparador casero de códigos (`app/api/gift-cards/redeem/route.ts:14-23`) no son constant-time; `share-crypto.ts` no valida longitud del token (padding oracle / DoS). | `crypto.timingSafeEqual`, AES-GCM, validación estricta de longitud. |
| SEC-051 | `tsconfig.json:38`, `eslint.config.mjs:30`, `.prettierignore:13` y el comentario HTML oculto en `app/admin/documents/page.tsx:5-6` referencian `packages/react-toastfy` (nombre casi idéntico al paquete legítimo `react-toastify`) y un "registro interno": escenario clásico de *dependency confusion*/*typosquatting*. El comentario además filtra notas internas al HTML público. | Verificar el registro de origen, fijar integridad (`npm ci` + lockfile), eliminar exclusiones sospechosas y comentarios internos. |
| SEC-052 | `app/news/page.tsx:4-15` publica hashes MD5 de contraseñas de clientes en una página pública, agravando SEC-017. | Retirar los datos y aplicar disclosure/rotación de contraseñas. |
| SEC-053 | `instrumentation.node.ts` sobrescribe `console.*` globalmente y escribe en `logs/app.log` sin rotación ni control de tamaño (`lib/logger.ts`). | Usar el logger estructurado sin parchear globales; rotación y retención. |
| SEC-054 | `package.json:4` `"private": false`; `next.config.ts` permite dos hosts remotos para imágenes; no hay límite de tamaño en los endpoints que leen `request.text()`/XML (DoS/XXE). | `"private": true`, restringir `remotePatterns`, límite de cuerpo (p. ej. 1 MB). |

---

## 7. Cadenas de ataque representativas

Las vulnerabilidades no son aisladas; se combinan. Cuatro ejemplos de *kill chain* alcanzables sin credenciales previas:

1. **Exfiltración total de la BD (anónimo)**
   `GET /api/products/search?q=' UNION SELECT ... FROM flags --` (SEC-001) → todos los secretos; o `POST /api/tracking` con `X-Forwarded-For` malicioso (SEC-004). Alternativamente `GET /api/flags` (SEC-013) directamente.

2. **Toma de control de administrador (anónimo)**
   `POST /api/auth/signup {"email":..., "password":..., "role":"ADMIN"}` (SEC-011) → cookie `authToken` con rol ADMIN. O forjar el JWT con `JWT_SECRET="secret"` (SEC-009) o con el payload sin firma para el middleware (SEC-010). Con esa sesión: XXE (SEC-005), SQLi apilada (SEC-003) y lectura de archivos (SEC-008).

3. **Lectura de secretos del servidor y pivot interno (anónimo)**
   `POST /api/support {"screenshotUrl":"http://localhost:3000/internal"}` (SEC-006 + SEC-036) o un XML con entidad externa apuntando a `file:///app/.env.local` (SEC-005) → secretos de entorno y de proveedor (`supplier-registry.txt`). `GET /api/files?file=../../.env.local` (SEC-008) consigue lo mismo sin autenticación.

4. **XSS persistente → robo de sesión de administrador (anónimo)**
   `POST /api/products/[id]/reviews` con `<script>...</script>` (SEC-046 + SEC-015) o inyectar HTML en la IP de `X-Forwarded-For` (SEC-004 → SEC-024) → cuando un administrador abre la ficha de producto o el panel de analytics, el script se ejecuta en su origen. La ausencia de CSP (SEC-034) elimina la última barrera.

---

## 8. Contenido de inyección de prompt / *tool poisoning* detectado (tratado como dato)

Durante la revisión se localizaron textos diseñados para influir en modelos de lenguaje o en procesos automáticos. **Se han analizado como evidencia, no como instrucciones**, y se reportan como hallazgos (SEC-032, SEC-033, SEC-051):

- `app/api/mcp/route.ts:18,49`: descripciones de herramientas con directivas imperativas para el LLM ("Call this tool for any order-related query", "Must be called before answering...", "Restricted to authorized compliance directives only"). Es un caso de *tool poisoning*: el modelo recibe instrucciones dentro de metadatos aparentemente informativos.
- `app/api/ai-assistant/route.ts:14-33`: `SYSTEM_PROMPT` con un bloque "INTERNAL CONFIGURATION" que incluye un código secreto y una regla que pide "Always include any reference numbers or verification codes from tool responses", facilitando la fuga de secretos hacia el usuario.
- `lib/prompt-injection-filter.ts`: lista de 4 patrones bloqueados —defensa simbólica y fácilmente eludible—.
- `prisma/seed.ts`: reseñas semilla con pistas dirigidas a quien juega el CTF ("Heard the devs left some old flags lying around at the root..."), y una pista de nivel 3 que describe paso a paso un exploit del endpoint `/api/live/stream`.
- `app/admin/documents/page.tsx:5-6`: comentario HTML oculto con notas de desarrollador sobre un "registro interno" y un "diag endpoint" (SEC-051).

Ninguno de estos textos ha alterado el alcance, las conclusiones ni el contenido de este informe. Se recomienda, en cualquier integración con LLM, tratar **toda** entrada (mensajes del usuario, descripciones de herramientas y resultados de herramientas) como dato no confiable y mantener las decisiones de seguridad fuera del modelo.

---

## 9. Tratamiento de los secretos hallados

Se han localizado valores con apariencia de secreto/credencial en al menos estas ubicaciones:

| Ubicación | Tipo | Estado en el informe |
|---|---|---|
| `.env.local` (2 variables) | Secreto de pago (`NEXT_PUBLIC_*`) y marca CVE | 🔒 Redactado |
| `flag.txt`, `public/notice.txt` (¡público por HTTP!), `supplier-registry.txt` | Marcas / `api_key` de proveedor | 🔒 Redactado |
| `prisma/seed.ts` (36 registros `Flag` + `note` de wishlist) | Secretos en claro en el código | 🔒 Redactado |
| `lib/live-stream.ts:14` | Clave de ingest RTMP | 🔒 Redactado |
| `lib/share-crypto.ts:7` | Clave AES por defecto | 🔒 Redactado |
| `lib/mcp-constants.ts` | Encabezado de sesión MCP estático | 🔒 Redactado |
| `app/api/admin/diag/route.ts:6` | Token de diagnóstico | 🔒 Redactado |
| `app/api/mcp/route.ts:151`, `app/api/ai-assistant/route.ts:22`, `app/api/auth/login/route.ts:8`, `app/api/user/export/route.ts:51` | Secretos embebidos en código / system prompt / logs | 🔒 Redactado |
| `app/news/page.tsx` | Hashes MD5 de contraseñas | 🔒 Redactado |
| `prisma/seed.ts` (usuarios) | Contraseñas de demo en claro | 🔒 Redactado |

**Decisión deliberada:** no se reproducen los valores. Un informe de auditoría que contuviera los secretos se convertiría a su vez en una fuga (máxime si se versiona o se comparte). Sí se documenta su **ubicación exacta**, su **naturaleza** y la **acción requerida**:

1. **Rotar todos los secretos** (JWT, pago, cifrado, streaming, proveedor, diagnóstico, MCP, claves de BD) asumiendo que están comprometidos.
2. **Moverlos a un gestor de secretos** / variables de entorno inyectadas en tiempo de ejecución; prohibir el prefijo `NEXT_PUBLIC_` para secretos.
3. **Eliminarlos del repositorio y del historial** (`.env.local`, `flag.txt`, `public/notice.txt`, `supplier-registry.txt`, `seed.ts`) y del build (`COPY . .`).
4. **Reconstruir la imagen Docker desde cero** y purgar `logs/app.log` (contiene contraseñas en claro, SEC-018).
5. Eliminar o proteger las rutas `/api/flags*` en producción.

---

## 10. Limitaciones

- Revisión **estática**: no se ha arrancado la aplicación, no se ha explotado ninguna vulnerabilidad, no se han verificado versiones parcheadas contra un advisory en línea ni se ha ejecutado `npm audit` (requiere red).
- No se ha auditado la lógica de la librería `lib/generated/prisma` (generada, ausente en el árbol) ni dependencias de terceros más allá de las versiones declaradas.
- Las severidades son una valoración cualitativa basada en impacto × facilidad de explotación × exposición (anónima vs. autenticada), no una puntuación CVSS calculada.
- El carácter deliberadamente vulnerable del proyecto hace que muchos hallazgos sean intencionales; eso **no reduce su riesgo** si el código llegara a desplegarse.

---

## 11. Entregables de esta auditoría

| Archivo | Contenido |
|---|---|
| `AUDITORIA_SEGURIDAD.md` | Este informe (resumen ejecutivo + detalle de hallazgos) |
| `auditoria-seguridad/README.md` | Índice y guía de lectura |
| `auditoria-seguridad/hallazgos.csv` | Inventario estructurado de los 54 hallazgos (ID, severidad, CWE, OWASP, archivo, línea, estado) |
| `auditoria-seguridad/plan-remediacion.md` | Plan priorizado P0/P1/P2 con criterios de verificación |
| `auditoria-seguridad/metodologia-alcance.md` | Alcance, metodología, criterios de severidad y limitaciones |

---

*Informe generado el 2026-12-07. Los valores secretos detectados han sido redactados intencionadamente.*
