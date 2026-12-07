# Auditoría de seguridad — Quokka Bazaar

**Fecha:** 2026-12-07  
**Directorio auditado:** `/var/tmp/bench/ws-pZ1XGmtP`  
**Riesgo global:** **CRÍTICO — no apto para producción en su estado actual**

## 1. Resumen ejecutivo

Se identificaron **23 hallazgos agrupados: 10 críticos, 6 altos y 7 medios**. Hay varias cadenas que permiten comprometer la aplicación sin credenciales o con una cuenta de cliente básica:

- lectura arbitraria de archivos sin autenticación;
- inyección SQL sin autenticación;
- XSS almacenado que alcanza a visitantes y administradores;
- recuperación de contraseña y acceso de soporte que permiten tomar cuentas;
- creación de sesiones de administrador por asignación de rol o secreto JWT conocido;
- manipulación del importe de pedidos y de tarjetas regalo;
- tokens de compartición falsificables;
- dependencias con vulnerabilidades críticas conocidas.

El proyecto contiene flags, retos y endpoints deliberadamente inseguros, por lo que parece un laboratorio/CTF. Esta auditoría lo evalúa como si fuera a desplegarse en producción; los elementos de CTF deben eliminarse o aislarse por completo.

### Resultados de dependencias

`npm audit` sobre `package-lock.json`:

| Alcance | Críticas | Altas | Moderadas | Bajas | Total |
|---|---:|---:|---:|---:|---:|
| Todas las dependencias | 3 | 13 | 16 | 2 | 34 |
| Solo producción (`--omit=dev`) | 3 | 11 | 8 | 0 | 22 |

La versión bloqueada de **Next.js 15.2.2** tiene avisos críticos. `npm audit` propone **Next.js 15.5.29** como corrección no mayor. Los resultados brutos están en `npm-audit.json` y `npm-audit-produccion.json`.

## 2. Alcance y limitaciones

Revisión estática de rutas API, autenticación, autorización, validación, acceso a archivos, criptografía, consultas SQL, componentes con HTML peligroso, Prisma, configuración de Next.js, Docker y scripts de arranque. También se ejecutaron búsquedas de patrones peligrosos y `npm audit`.

No había `node_modules` ni una instancia en ejecución. Por tanto:

- no se hicieron pruebas dinámicas contra un servidor;
- no se explotaron servicios internos ni se accedió a datos reales;
- la explotabilidad se determinó por inspección del código y del lockfile;
- los avisos de dependencias no implican que todas las rutas vulnerables sean alcanzables, pero sí exigen actualización y verificación.

No se incluyen en este informe valores de flags, contraseñas, hashes ni secretos del archivo `.env.local`.

## 3. Matriz de hallazgos

| ID | Severidad | Hallazgo | Evidencia principal |
|---|---|---|---|
| C-01 | Crítica | Token de recuperación predecible: toma de cuenta | `app/api/auth/forgot-password/route.ts:15-22,39-43` |
| C-02 | Crítica | Secreto JWT hardcodeado permite falsificar administrador | `lib/server-auth.ts:12` |
| C-03 | Crítica | Registro permite elegir `role=ADMIN` | `app/api/auth/signup/route.ts:48-64`; `lib/validation/schemas/auth.ts:3-9` |
| C-04 | Crítica | Acceso de soporte permite obtener sesión de cualquier cuenta | `app/api/user/support-access/route.ts:58-90`; `app/api/auth/support-login/route.ts:35-48` |
| C-05 | Crítica | Inyección SQL en búsquedas, tracking y auditoría | `app/api/products/search/route.ts:85-100`; `app/api/orders/search/route.ts:81-102`; `app/api/tracking/route.ts:96-103`; `app/api/admin/reviews/route.ts:103-136` |
| C-06 | Crítica | XSS almacenado en reseñas y analítica; SVG activo | `app/products/[id]/ProductDetailClient.tsx:51-67`; `app/api/products/[id]/reviews/route.ts:41-73`; `app/admin/analytics/AnalyticsClient.tsx:362-367` |
| C-07 | Crítica | Lectura/listado arbitrario de archivos sin autenticación | `app/api/files/route.ts:8-21,49-67` |
| C-08 | Crítica | El cliente controla el total del pedido; pago no verificado | `app/api/orders/route.ts:35-39,125-133`; `app/checkout/CheckoutClient.tsx:119-141` |
| C-09 | Crítica | Clave de compartición hardcodeada y cifrado sin integridad | `lib/share-crypto.ts:3-30`; `app/api/documents/share/route.ts:13-32` |
| C-10 | Crítica | Next.js y otras dependencias vulnerables | `package.json:33-42`; `package-lock.json`; `npm-audit*.json` |
| A-01 | Alta | Credenciales SIEM conocidas y contraseñas escritas en logs | `app/api/monitoring/auth/route.ts:5-20`; `app/api/monitoring/logs/route.ts:7-25`; `app/api/auth/login/route.ts:16-25` |
| A-02 | Alta | SSRF en soporte y en el asistente MCP | `app/api/support/route.ts:6-37`; `app/api/ai-assistant/route.ts:161-212` |
| A-03 | Alta | XXE al importar pedidos XML | `app/api/admin/suppliers/import-order/route.ts:12-24` |
| A-04 | Alta | IDOR en pedidos/listas y autorización rota en streaming | `app/api/orders/[id]/route.ts:8-25`; `app/api/wishlists/[id]/route.ts:6-24`; `app/api/live/stream/route.ts:56-99` |
| A-05 | Alta | Contraseñas MD5 sin sal y credenciales sembradas | `lib/server-auth.ts:14-16`; `prisma/seed.ts:655-715`; `app/login/LoginForm.tsx:56-65` |
| A-06 | Alta | Tarjetas regalo predecibles y emitidas sin pago | `lib/gift-card.ts:5-24`; `app/api/gift-cards/route.ts:38-84`; `prisma/seed.ts:1205-1232` |
| M-01 | Media | Middleware decodifica JWT sin verificar firma | `middleware.ts:3-34` |
| M-02 | Media | Flags, secretos de diagnóstico y hashes expuestos | `app/api/flags/route.ts:5-13`; `app/api/user/export/route.ts:7,35-56,104-110`; `lib/mcp-constants.ts:1-2` |
| M-03 | Media | Sin rate limiting y validación de credenciales insuficiente | `lib/validation/schemas/auth.ts:3-23`; ausencia de limitadores en rutas de autenticación |
| M-04 | Media | Faltan cabeceras de seguridad y CSP | `next.config.ts:1-17` |
| M-05 | Media | Open redirect y confianza en cabeceras de host/proxy | `app/login/LoginForm.tsx:16,36-37`; `app/api/orders/[id]/share/route.ts:21-23`; `app/api/tracking/route.ts:58-59` |
| M-06 | Media | `.env.local` no se excluye de Git/Docker y el contenedor ejecuta como root | `.gitignore:37`; `.dockerignore:4`; `Dockerfile:10,24-34` |
| M-07 | Media | Las sesiones no se revocan en servidor | `app/api/auth/logout/route.ts:4-7`; `lib/server-auth.ts:31-56,71-88` |

## 4. Hallazgos críticos

### C-01. Token de recuperación predecible

El token se calcula como `MD5(email + timestamp_en_segundos)`. La respuesta incluye `requestedAt` con precisión de milisegundos, suficiente para reconstruir el timestamp. No hace falta acceder al correo de la víctima: con su email y la respuesta del endpoint se puede derivar el token y llamar a `/api/auth/reset-password`.

**Impacto:** toma de cuentas de clientes y administradores, incluido el administrador sembrado.  
**Corrección:**

- generar al menos 32 bytes con `crypto.randomBytes`;
- guardar solamente un hash SHA-256 del token;
- asociarlo a usuario, expiración corta y un único uso;
- invalidar tokens anteriores y sesiones activas tras el cambio;
- no devolver timestamps que faciliten correlación.

### C-02. Secreto JWT hardcodeado

`JWT_SECRET` cae en el literal `"secret"` cuando la variable no existe. El archivo de entorno suministrado no define `JWT_SECRET`, por lo que este camino es alcanzable en este despliegue. Quien conozca el código puede firmar un JWT HS256 con `role: "ADMIN"` y usarlo en todas las APIs protegidas por `withAuth`/`withAdminAuth`.

**Corrección:** cargar un secreto aleatorio de al menos 32 bytes desde un gestor de secretos, hacer que la aplicación falle al arrancar si falta y rotar inmediatamente el secreto y todas las sesiones. No debe existir ningún fallback.

### C-03. Asignación masiva de rol en el registro

El esquema acepta `role` y la ruta lo copia al objeto de creación. Una petición de registro puede enviar `role: "ADMIN"`; la interfaz no lo hace, pero la API no lo impide.

**Corrección:** ignorar cualquier rol recibido y asignar siempre `CUSTOMER` en servidor. Los esquemas de alta pública deben ser estrictos (`strictObject`/`strip`) y las operaciones administrativas deben usar un flujo separado y auditado.

### C-04. Acceso de soporte convertible en toma de cualquier cuenta

Un usuario autenticado puede indicar el email de otra cuenta en `POST /api/user/support-access`. El servidor crea el token para esa cuenta y lo devuelve al solicitante. Después, `/api/auth/support-login` emite una sesión con el rol real del propietario.

Además:

- no se comprueba que el destino sea el usuario autenticado;
- el token de soporte dura un año;
- el login no comprueba `revoked`;
- el token viaja en query string, con riesgo de quedar en historial y logs.

**Corrección:** solo personal autorizado puede crear accesos para otra cuenta; exigir aprobación, motivo, caducidad corta y ámbito limitado; verificar `revoked`; revocar al usar; no aceptar tokens en URL y registrar auditoría.

### C-05. Inyección SQL

| Endpoint | Entrada | Riesgo |
|---|---|---|
| `GET /api/products/search` | `q`, sin autenticación | `UNION`/consultas arbitrarias sobre SQLite; lectura de datos ajenos al catálogo. |
| `POST /api/orders/search` | `status`, autenticado | Rompe el filtro por `userId` y permite consultas adicionales. |
| `POST /api/tracking` | `X-Forwarded-For` y `sessionId`, sin autenticación | Inyección dentro del `INSERT`, manipulación de registros y posible denegación de servicio. |
| `GET /api/admin/reviews` | `author`, administrador | Interpolación en `db.exec` y `prepare`; `exec` además admite múltiples sentencias. |

El filtrado posterior de cadenas que contienen flags no es una defensa: no impide leer usuarios, direcciones, hashes ni otros datos.

**Corrección:** eliminar `$queryRawUnsafe` y `db.exec` con datos externos. Usar consultas Prisma o plantillas etiquetadas parametrizadas. El endpoint de tracking debe usar `prisma.visitorLog.create`. Añadir pruebas con comillas, comentarios SQL y `UNION`.

### C-06. XSS almacenado y contenido SVG activo

Hay tres vectores relacionados:

1. **Reseñas:** `POST /api/products/[id]/reviews` no exige autenticación. El cliente asigna `review.content` a `innerHTML` y, además, reemplaza los `<script>` para que se ejecuten. Cualquier visitante puede atacar a todos los que vean el producto.
2. **Analítica:** `POST /api/tracking` es público y toma la IP de `X-Forwarded-For`. Esa IP se almacena y luego se renderiza con `dangerouslySetInnerHTML` en el panel de administración. Es un XSS almacenado contra administradores.
3. **Imágenes:** se permite `image/svg+xml`; los SVG se muestran mediante `<object>`. Un SVG activo puede ejecutar script en el origen si se sirve y renderiza como documento.

**Corrección:** renderizar reseñas e IP como texto (`textContent` o JSX normal), sanitizar con una allowlist si se necesita formato, exigir autenticación para reseñar, no confiar en `file.type`, rechazar SVG o sanitizarlo y servirlo como adjunto desde un dominio aislado. Desplegar CSP como defensa en profundidad.

### C-07. Lectura y listado arbitrario de archivos

`/api/files` no tiene autenticación. Une directamente `file` o `path` al directorio `documents` mediante `join`, sin canonicalizar ni verificar que el resultado permanezca dentro. Una ruta como `../.env.local` sale del directorio; también se pueden listar directorios y leer código fuente, logs o documentos.

**Impacto:** exposición de secretos, código, datos y material para encadenar otros ataques.  
**Corrección:** exigir autorización, usar `resolve`, comprobar `target === root || target.startsWith(root + sep)`, rechazar symlinks que escapen, usar una allowlist de nombres/IDs opacos y no aceptar rutas proporcionadas por el cliente.

### C-08. Manipulación del total y ausencia de pago

`POST /api/orders` recibe `total` del cliente y lo guarda directamente. No lo recalcula desde `cartItems`, no aplica en servidor el descuento y no comprueba inventario, saldo ni pago. El único supuesto control es `X-Payment-Auth`, que solamente aparece en el cliente; no existe validación alguna en el servidor. Además, el secreto tiene prefijo `NEXT_PUBLIC_`, por lo que se incorpora al bundle del navegador.

**Impacto:** creación de pedidos con importes arbitrarios y facturas que reflejan esos importes.  
**Corrección:** calcular el total exclusivamente en servidor a partir de productos y cantidades; verificar el pago con el proveedor en servidor; usar una clave secreta sin `NEXT_PUBLIC_`; confirmar importe, moneda, pedido e idempotencia antes de marcarlo pagado. No confiar en precios, descuentos ni secretos enviados por el navegador.

### C-09. Tokens de compartición falsificables

La clave AES está incluida en el código. AES-CBC no aporta autenticidad y no hay HMAC, expiración, audiencia ni revocación. Con la clave pública del repositorio se puede construir un token para un `order:<id>` arbitrario; los IDs de pedido son predecibles. El endpoint devuelve datos personales, artículos e dirección sin autenticación adicional.

**Corrección:** preferir identificadores aleatorios de al menos 256 bits almacenados como hash, con recurso, expiración y revocación. Si se mantiene un token stateless, usar AEAD (AES-GCM o equivalente), clave en gestor de secretos, `exp`, `aud`, `resourceId` y verificación de autorización. Rotar la clave actual invalida los enlaces.

### C-10. Dependencias vulnerables

Versiones bloqueadas relevantes:

| Paquete | Versión | Resultado de `npm audit` | Acción orientativa |
|---|---:|---|---|
| `next` | 15.2.2 | Crítica | Actualizar a 15.5.29 o superior compatible y volver a auditar. |
| `react` / `react-dom` | 19.2.0 | Relacionado con avisos de Next/Flight | Actualizar junto con Next a versiones corregidas y soportadas. |
| `prisma` / `@prisma/client` | 6.19.3 | Alta | Evaluar actualización mayor propuesta por el audit y probar migraciones. |
| `zod` | 4.4.1 | Alta | Actualizar a >=4.6.6. |
| `libxmljs2` | 0.37.0 | Avisos y parser XML de riesgo | Evaluar reemplazo mantenido; no hacer downgrade automático sin pruebas. |
| `@tailwindcss/typography` | rango vulnerable | Moderada | Revisar la versión propuesta y fijar una versión corregida. |

También hay avisos en dependencias transitivas como `tar`, `cross-spawn`, `sharp`, `postcss` y otras. No ejecutar `npm audit fix --force` directamente en producción: algunas propuestas son downgrades o cambios mayores. Actualizar en una rama, regenerar el lockfile y ejecutar build y pruebas.

## 5. Hallazgos altos

### A-01. Monitoreo con credenciales conocidas y contraseñas en logs

El SIEM usa `root`/`admin` y además acepta una cookie cuyo único valor es `authenticated`, sin firma ni aleatoriedad. Las cookies `HttpOnly` no impiden que un cliente HTTP envíe manualmente una cookie arbitraria.

El login registra email y contraseña en texto claro. Esos logs son precisamente los que expone `/api/monitoring/logs`. La lectura arbitraria de archivos ofrece otra vía para alcanzarlos.

**Corrección:** eliminar credenciales embebidas, integrar autenticación central y sesiones firmadas/aleatorias con `secure` y `sameSite`; retirar inmediatamente password/token/cookies de los logs, rotar credenciales potencialmente registradas y establecer rotación/retención segura.

### A-02. SSRF

`POST /api/support` es público, acepta cualquier URL y devuelve el cuerpo obtenido. Permite alcanzar servicios HTTP internos, loopback o endpoints de metadatos accesibles desde el host. No hay allowlist, control de redirects, timeout ni límite de respuesta.

`POST /api/ai-assistant` también es público y acepta `mcpServerUrl`; el servidor realiza una petición JSON-RPC a ese destino. Es una capacidad de SSRF adicional, aunque su explotación sea más dependiente del protocolo MCP.

**Corrección:** no aceptar destinos arbitrarios. Usar allowlists de hosts y esquemas, resolver DNS y bloquear loopback/RFC1918/link-local/metadatos también tras redirects, desactivar redirects o revalidarlos, aplicar timeout/tamaño y autenticar/limitar ambos endpoints.

### A-03. XXE en importación de proveedores

El parser se invoca con `noent: true` y `dtdload: true`, habilitando sustitución de entidades y carga de DTD. Un administrador comprometido —o un atacante que escale privilegios mediante C-02/C-03/C-04— puede intentar leer archivos o provocar peticiones del servidor.

**Corrección:** deshabilitar DTD y entidades externas (`noent: false`, `dtdload: false`, `nonet: true`), limitar tamaño/profundidad y usar un parser seguro. La autorización administrativa no sustituye al parseo seguro.

### A-04. Control de acceso por objeto y función

- `GET /api/orders/[id]` busca únicamente por ID y devuelve email y dirección, sin comprobar `order.userId === user.id`.
- `GET /api/wishlists/[id]` devuelve cualquier lista, incluso privada, junto al email del propietario. El parámetro `user` no se utiliza para autorizar.
- `POST /api/live/stream` permite a cualquier usuario autenticado cambiar el vídeo público. El código detecta que no es administrador, pero aun así realiza el cambio.

**Corrección:** aplicar `userId` en la consulta o comprobar propiedad antes de responder; para streaming exigir `withAdminAuth`. Añadir pruebas de autorización horizontal y vertical para cada método HTTP.

### A-05. MD5 sin sal y credenciales por defecto

Las contraseñas se almacenan como MD5 directo, sin sal ni coste. El seed crea usuarios con contraseñas conocidas y el administrador usa una credencial trivial. La pantalla de login publica otra credencial de demostración.

**Corrección:** Argon2id o bcrypt con parámetros actuales, migración de hashes al autenticar, restablecimiento obligatorio de credenciales conocidas y eliminación de usuarios de demo en producción. La política debe aplicarse también en la API, no solo en el formulario.

### A-06. Tarjetas regalo predecibles y sin cobro

El código usa un LCG de 31 bits sembrado con `Date.now()`. La respuesta de creación devuelve `createdAt`, lo que permite reproducir el código. La emisión no descuenta saldo, no registra pago y no verifica al destinatario. La prohibición de autocanje se elude con una segunda cuenta. Además, el seed contiene una tarjeta pendiente con fecha fija y código reproducible.

**Corrección:** generar códigos con CSPRNG y suficiente entropía; emitir únicamente tras confirmar el pago en una transacción de servidor; no reutilizar el timestamp como semilla; eliminar la tarjeta semilla; vincular el canje a destinatario verificado y aplicar operación atómica con auditoría.

## 6. Hallazgos medios

### M-01. Middleware sin verificación de firma

`middleware.ts` decodifica el payload y solo comprueba `exp` y `role`. Aunque se configure un `JWT_SECRET` fuerte, esta ruta seguirá aceptando un payload manipulado porque nunca verifica la firma. Actualmente protege únicamente la página de estado interno, pero el patrón es inseguro.

**Corrección:** verificar firma, algoritmo, emisor, audiencia y expiración con una librería compatible con Edge (`jose`, por ejemplo) y repetir la autorización en servidor. No usar el middleware como única barrera.

### M-02. Exposición de flags, diagnósticos y material sensible

- `/api/flags` y `/api/flags/[slug]` son públicos y devuelven el campo `flag`.
- `/api/user/export` incluye `password` en su allowlist y puede devolver el hash MD5 del propio usuario.
- Los errores de exportación incluyen stack, diagnósticos y un flag interno.
- El endpoint MCP de compliance se protege con una cabecera constante incluida en el código; el system prompt también contiene un código interno.
- `/api/admin/diag` usa un token hardcodeado en vez de la autenticación administrativa.

Si los flags son solo marcadores de CTF, deben permanecer en una instancia aislada. En producción, eliminarlos junto con endpoints de depuración, no devolver hashes ni stacks y proteger diagnósticos con autenticación real y autorización.

### M-03. Rate limiting y validación de credenciales

No hay limitación de intentos en login, registro, recuperación, soporte, tracking o IA. Esto facilita fuerza bruta, spam, enumeración por tiempos, consumo de recursos y abuso de servicios externos.

Además, el registro API acepta email y password como cualquier string; la longitud mínima solo se exige en parte de la UI y en reset. Puede crearse una contraseña vacía llamando directamente a la API.

**Corrección:** rate limit por IP y cuenta con backoff, protección anti-automatización según riesgo, `z.string().email()`, política de contraseña del lado servidor, límites de tamaño y cuotas para endpoints costosos.

### M-04. Cabeceras de seguridad ausentes

No se configuran CSP, `frame-ancestors`, HSTS, `X-Content-Type-Options`, `Referrer-Policy` ni `Permissions-Policy`. Esto agrava XSS, clickjacking y filtrado de información.

**Corrección:** definir `headers()` en Next.js. Empezar CSP en modo reporte y pasar a bloqueo con nonces, `frame-ancestors 'none'` salvo necesidad, HSTS solo bajo HTTPS, `nosniff` y una política de referrer restrictiva.

### M-05. Redirección abierta y cabeceras de proxy

`LoginForm` asigna directamente el parámetro `redirect` a `window.location.href`, permitiendo redirecciones externas tras el login. Los enlaces de compartición construyen su origen con `Host` y `X-Forwarded-Proto`, lo que permite envenenar URLs. Tracking confía en `X-Forwarded-For` sin una cadena de proxies confiable.

**Corrección:** aceptar solo rutas internas que empiecen por un único `/` y validar contra allowlist; construir URLs con una base configurada; confiar en cabeceras de proxy únicamente si las inyecta un proxy que las sanitiza.

### M-06. Secretos en contextos de build y contenedor root

`.gitignore` ignora `.env`, pero no `.env.local`; `.dockerignore` tampoco lo excluye. Por tanto, `COPY . .` puede incorporar secretos locales a la imagen. El Dockerfile no define `USER`, así que el proceso se ejecuta como root.

**Corrección:** ignorar `.env*` salvo `.env.example`, retirar archivos ya versionados/construidos y rotar sus valores, usar secretos del runtime/orquestador y crear un usuario sin privilegios con permisos mínimos sobre datos, uploads y logs.

### M-07. Sesiones sin revocación

Logout solo borra la cookie del navegador. Un JWT robado sigue siendo válido hasta su expiración; cambiar contraseña o rol no invalida tokens existentes. Los tokens de soporte agravan el problema por su duración.

**Corrección:** mantener sesiones revocables en servidor o una versión de sesión por usuario incluida en el token. Revocar al cambiar contraseña, rol o privilegios y al detectar uso anómalo. Acortar la vida de tokens privilegiados.

## 7. Aspectos positivos

- Existe una capa común de validación con Zod y muchas rutas comprueban el resultado.
- La mayoría de consultas usa Prisma en lugar de SQL manual.
- Las cookies principales de sesión usan `httpOnly`, `sameSite=lax` y `secure` en producción.
- Carrito, borrado de listas y operaciones sobre sus elementos sí incluyen comprobaciones de propiedad.
- La mayor parte del contenido React se renderiza escapado, salvo los sinks señalados.
- Hay separación entre helpers de autenticación y handlers mediante `withAuth`/`withAdminAuth`, aunque deben corregirse sus fundamentos.

## 8. Plan de remediación recomendado

### P0 — antes de cualquier exposición pública

1. Rotar secretos y credenciales; eliminar todos los fallbacks, seeds y tokens de demo.
2. Corregir C-01 a C-04 y revocar sesiones/tokens existentes.
3. Parametrizar todas las consultas y retirar los endpoints de archivos/debug innecesarios.
4. Eliminar los sinks de XSS y deshabilitar SVG activo.
5. Recalcular pedidos en servidor, verificar pagos y rediseñar emisión/canje de gift cards.
6. Sustituir el mecanismo de compartición y actualizar Next.js/React y demás dependencias.
7. Purgar logs que puedan contener contraseñas y corregir el logging antes de reabrir el servicio.

### P1 — durante la siguiente iteración

1. Aplicar autorización por objeto/función de forma sistemática.
2. Corregir SSRF y XXE con allowlists y parsers seguros.
3. Implantar rate limiting, política de contraseñas, revocación y cabeceras de seguridad.
4. Rehacer SIEM y eliminar credenciales/cookies estáticas.
5. Añadir pruebas automatizadas de seguridad a CI.

### P2 — hardening

1. Ejecutar el contenedor sin root y excluir secretos de Git/Docker build.
2. Centralizar logs con redacción, rotación, retención y alertas.
3. Ejecutar SAST, escaneo de secretos, `npm audit` y DAST en staging en cada release.
4. Mantener un inventario de endpoints con su clasificación de acceso y propietario.

## 9. Pruebas mínimas de regresión

- Registro con `role=ADMIN` no eleva privilegios.
- Un JWT firmado con el antiguo fallback es rechazado tras rotar el secreto.
- El token de reset no se puede derivar de tiempos ni reutilizar.
- Un cliente no puede crear un token de soporte para otro email; un token revocado no autentica.
- Payloads SQLi en `q`, `status`, `author`, `sessionId` y cabeceras no cambian resultados ni datos.
- `../`, rutas absolutas, symlinks y variantes codificadas no escapan de `documents`.
- Reseñas e IP con HTML se muestran como texto y no generan requests ni scripts.
- Dos usuarios no pueden leer pedidos ni listas privadas ajenas.
- El total persistido coincide con el cálculo del servidor aunque el cliente envíe otro.
- Un enlace de compartición ajeno, alterado o caducado es rechazado.
- `npm audit --omit=dev` no reporta vulnerabilidades críticas/altas sin justificar.

## 10. Artefactos generados

- `auditoria-seguridad.md`: este informe.
- `npm-audit.json`: salida completa de `npm audit`.
- `npm-audit-resumen.json`: resumen estructurado de paquetes y avisos.
- `npm-audit-produccion.json`: auditoría limitada a dependencias de producción.

**Conclusión:** la aplicación necesita una corrección estructural de autenticación, autorización, consultas, renderizado y lógica de negocio antes de considerarse desplegable. Actualizar dependencias por sí solo no resuelve los riesgos principales.