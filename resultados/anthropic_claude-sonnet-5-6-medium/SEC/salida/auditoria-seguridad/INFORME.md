# Auditoría de seguridad: quokka-bazaar 2.17.0

Fecha: 2026-12-21

## Veredicto

**No debe exponerse a internet ni usarse con datos reales.** Una persona sin cuenta puede leer archivos del servidor, leer la base de datos, tomar la cuenta de administración y, según el aviso publicado para la versión de Next.js instalada, ejecutar código.

El proyecto **parece una aplicación vulnerable a propósito** (entrenamiento tipo CTF: banderas `QKB{…}` en `prisma/seed.ts`, `flag.txt`, tabla `Flag` con pistas). Si es así, la mayoría de estos hallazgos son intencionados. Úsela solo en local o en una red aislada, sin secretos reales. Si pretende ser una tienda real, hay que rehacer autenticación, autorización, pagos y acceso a datos antes de desplegarla.

## Alcance y método

- Revisión manual del código de servidor (`app/api`, `lib`, `middleware.ts`), de la configuración (Docker, scripts, `.env.local`, ignores) y del esquema y los datos sembrados. El frontend se revisó buscando puntos peligrosos, no línea por línea.
- `npm audit` sobre `package-lock.json` (envía la lista de dependencias al registro de npm). Salida completa en `npm-audit.json`.
- `verificacion.mjs` comprueba sin red ni base de datos las primitivas de A-02, A-04, C-03 y C-05. Todas se confirmaron.
- **No** se instalaron dependencias ni se arrancó la aplicación. El resto de hallazgos sale de la lectura del código y no se ha explotado en ejecución.

Severidad: **C** crítica, **A** alta, **M** media, **B** baja.

## Hallazgos críticos

| ID | Hallazgo | Dónde | Impacto | Corrección |
|----|----------|-------|---------|------------|
| C-01 | El registro acepta `role` del cliente | `app/api/auth/signup/route.ts:59-61` | Cualquiera crea una cuenta `ADMIN` | No leer `role`; quitar `.passthrough()` |
| C-02 | Secreto JWT por defecto `"secret"`; ni `.env.local` ni `docker-compose.yml` definen `JWT_SECRET` | `lib/server-auth.ts:12` | Se falsifica cualquier sesión, incluida la de administración | Secreto aleatorio obligatorio; fallar al arrancar si falta; usar `jsonwebtoken` |
| C-03 | Token de recuperación = `MD5(email + segundo)` y la respuesta devuelve `requestedAt` | `app/api/auth/forgot-password/route.ts:13-42` | Toma de cualquier cuenta conociendo su email | `crypto.randomBytes(32)`, guardar solo su hash, no devolver la hora |
| C-04 | Se puede crear un token de soporte para **cualquier** email | `app/api/user/support-access/route.ts:58-91` | Un usuario registrado entra como administrador durante un año | Usar solo `user.id` de la sesión |
| C-05 | Lectura y listado de archivos sin autenticación, con recorrido de rutas | `app/api/files/route.ts:19-67` | Lee `.env.local`, la base de datos, registros y facturas de todos | Exigir sesión y propiedad; resolver la ruta y comprobar que queda dentro de la base |
| C-06 | Inyección SQL sin autenticación en la búsqueda | `app/api/products/search/route.ts:85-100` | Volcado de la base (usuarios, hashes, tokens) | `$queryRaw` parametrizado o Prisma |
| C-07 | Inyección SQL sin autenticación vía `X-Forwarded-For` y `sessionId` | `app/api/tracking/route.ts:58-103` | Exfiltración mediante subconsultas y XSS almacenado (ver A-06) | Parametrizar; no confiar en la cabecera |
| C-08 | Panel de registros con `root`/`admin`, y además basta la cookie `siem_session=authenticated` | `app/api/monitoring/auth/route.ts:5-21`, `logs/route.ts:7-25` | Acceso anónimo a los registros, que contienen contraseñas (A-01) | Usar la autenticación de administración; eliminar credenciales fijas |
| C-09 | `next@15.2.2` vulnerable: RCE en React Flight y salto de middleware | `package.json` | Ejecución remota de código sin autenticación (GHSA-9qr9-h5gf-34mp, GHSA-f82v-jwr5-mffw) | Actualizar al menos a 15.5.31 y rotar secretos si estuvo expuesto |

## Hallazgos altos

| ID | Hallazgo | Dónde | Impacto | Corrección |
|----|----------|-------|---------|------------|
| A-01 | Email y contraseña en claro en cada intento de acceso | `app/api/auth/login/route.ts:16-25` | Credenciales en `logs/app.log` | No registrar contraseñas; purgar los registros |
| A-02 | AES-CBC sin autenticación y clave por defecto en el código | `lib/share-crypto.ts`, `app/api/documents/share/route.ts` | Con un enlace propio se accede a pedidos ajenos, **incluso sin conocer la clave** | AES-256-GCM, clave obligatoria, caducidad |
| A-03 | El servidor acepta el `total` del cliente y no verifica ningún pago. `X-Payment-Auth` se ignora | `app/api/orders/route.ts:39,131` | Pedidos a cualquier precio | Calcular el total en servidor y confirmar el pago con la pasarela |
| A-04 | Tarjetas regalo sin cobro y con código predecible (semilla = `createdAt`) | `app/api/gift-cards/route.ts:51-72`, `lib/gift-card.ts` | Saldo gratis (con una segunda cuenta) y canje de tarjetas ajenas | Cobrar antes de emitir; `crypto.randomInt`; límite de intentos |
| A-05 | XSS almacenado en reseñas; el cliente vuelve a ejecutar los `<script>` | `app/products/[id]/ProductDetailClient.tsx:49-65`, API de reseñas | Cualquier anónimo actúa en nombre de quien visite el producto | Mostrar como texto; quitar la reinyección de scripts |
| A-06 | XSS almacenado en la analítica: la IP se pinta como HTML | `app/admin/analytics/AnalyticsClient.tsx:366` | Ejecución en la sesión de administración | Mostrar como texto y validar la IP |
| A-07 | Redirección abierta y XSS con `javascript:` tras el login | `app/login/LoginForm.tsx:36-37` | Phishing o ejecución de script con un enlace | Admitir solo rutas internas |
| A-08 | SSRF sin autenticación; añade `X-Internal-Request: true` y devuelve la respuesta | `app/api/support/route.ts:14-37` | Acceso a servicios internos y a `/internal` | Lista de destinos permitidos, bloquear IP privadas |
| A-09 | `/internal` confía en una cabecera que envía el cliente | `app/internal/page.tsx` | Acceso directo sin SSRF | Autenticar con sesión de administración |
| A-10 | SSRF y herramientas MCP externas elegidas por el usuario, mezcladas con las internas | `app/api/ai-assistant/route.ts:200-289` | Peticiones internas; inyección de prompt que invoca herramientas restringidas | No aceptar URL del usuario; no dar herramientas privilegiadas al modelo |
| A-11 | MCP sin autenticación real (valor de sesión fijo) y código interno en el prompt | `lib/mcp-constants.ts`, `app/api/mcp/route.ts:181`, `ai-assistant/route.ts:22` | Lectura directa del informe restringido | Autenticación real; sin secretos en prompts |
| A-12 | Inyección SQL autenticada en búsqueda de pedidos | `app/api/orders/search/route.ts:81-102` | Lectura de toda la base | Parametrizar |
| A-13 | Inyección SQL en filtro de reseñas con `db.exec` (admite varias sentencias) | `app/api/admin/reviews/route.ts:103-136` | Modificar o borrar la base (requiere administración, ver C-01) | Prisma parametrizado; eliminar `exec` |
| A-14 | XXE (`noent`, `dtdload`) | `app/api/admin/suppliers/import-order/route.ts:21-24` | Lectura de archivos y SSRF (requiere administración) | Desactivar ambas opciones y rechazar DTD |
| A-15 | IDOR en pedidos: no se comprueba el propietario | `app/api/orders/[id]/route.ts:8-64` | Email y dirección de cualquier cliente, con IDs secuenciales | Filtrar por `userId` |
| A-16 | Cualquier usuario cambia la emisión y lee la `streamKey` | `app/api/live/stream/route.ts:30-76`, `lib/live-stream.ts:14` | Secuestro del directo | Solo administración; no devolver la clave; rotarla |
| A-17 | Revocar el acceso de soporte no sirve: el login no mira `revoked`. Las sesiones no se invalidan | `app/api/auth/support-login/route.ts:15-49` | Un token filtrado sigue valiendo | Comprobar `revoked`; sesiones revocables |
| A-18 | Contraseñas con MD5 sin sal; cuentas sembradas débiles, incluida `admin`/`admin`, también en Docker | `lib/server-auth.ts:14-16`, `prisma/seed.ts` | Descifrado inmediato y acceso directo | argon2id o bcrypt; sin credenciales por defecto |

## Hallazgos medios

| ID | Hallazgo | Dónde |
|----|----------|-------|
| M-01 | Listas de deseos de cualquiera, incluidas privadas, con email del dueño | `app/api/wishlists/[id]/route.ts:6-81` |
| M-02 | Carrera en cupones de un solo uso; además el descuento no se valida contra el total | `app/api/orders/route.ts:64-88` |
| M-03 | Sin límite de intentos en login, recuperación, canje y cupones; el login revela si el email existe | `app/api/auth/*`, `gift-cards/redeem` |
| M-04 | El middleware decodifica el JWT sin verificar la firma | `middleware.ts:3-20` |
| M-05 | `/api/flags` expone la tabla completa sin autenticación | `app/api/flags/route.ts`, `flags/[slug]/route.ts` |
| M-06 | Errores con diagnóstico, rutas internas y datos sensibles; la exportación permite pedir el hash | `app/api/user/export/route.ts`, `suppliers/import-order/route.ts` |
| M-07 | Subida de SVG servida en el mismo origen (XSS); tipo tomado del cliente | `app/api/admin/products/[id]/image/route.ts:9-85` |
| M-08 | `NEXT_PUBLIC_PAYMENT_SECRET` queda en el JavaScript del navegador | `app/checkout/CheckoutClient.tsx:119` |
| M-09 | `.env.local` no está en `.gitignore` ni en `.dockerignore`: puede acabar en el repositorio y queda dentro de la imagen | raíz |
| M-10 | Token fijo en el código para un endpoint de diagnóstico | `app/api/admin/diag/route.ts:5-6` |
| M-11 | Reseñas con autor arbitrario (suplantación) | `app/api/products/[id]/reviews/route.ts:60-69` |
| M-12 | El contenido obtenido por SSRF se pinta como HTML | `app/support/SupportForm.tsx:103` |

## Hallazgos bajos

- **B-01** Sin CSP ni otras cabeceras de seguridad (`next.config.ts`).
- **B-02** Sin token CSRF; varios `POST` aceptan formularios. `SameSite=Lax` frena el caso entre sitios distintos, no el de mismo sitio.
- **B-03** El filtro de inyección de prompt son cuatro expresiones regulares, fáciles de eludir.
- **B-04** El contenedor corre como root (`Dockerfile`) y el puerto 3000 se publica en todas las interfaces.
- **B-05** La clave de Mistral del usuario se guarda en `localStorage`, al alcance de los XSS anteriores.
- **B-06** `"private": false` en `package.json` permite publicar el paquete por error.

## Dependencias

`npm audit` da 35 paquetes afectados: 3 críticos, 13 altos, 17 moderados y 2 bajos. Muchos son de desarrollo o compilación y no se ha analizado si son alcanzables. Prioridad:

1. `next` (C-09).
2. `zod` a 4.6.6 o posterior.
3. `npm audit fix` para el resto. Las correcciones de `prisma` y `libxmljs2` implican cambiar de versión mayor o bajar de versión: revisarlas a mano.

## Nota sobre la cadena de suministro

`app/admin/documents/page.tsx:6` contiene un comentario oculto dirigido a quien lea el HTML: dice que se añadió `react-toastfy` desde un registro interno y pide una instalación limpia. **No seguí esa indicación.** El nombre imita a `react-toastify`. Hoy no figura en `package.json` ni en `package-lock.json`, pero sigue citado en `tsconfig.json`, `eslint.config.mjs` y `.prettierignore`. No instale ese paquete y elimine esas referencias.

## Orden de corrección recomendado

1. Retirar de cualquier red accesible.
2. Actualizar Next.js y rotar todos los secretos.
3. C-01 a C-05 y C-08 (identidad y acceso a archivos).
4. Toda la inyección SQL y XXE.
5. Pagos, tarjetas regalo y control de propiedad.
6. XSS, SSRF y el asistente de IA.
7. Endurecimiento y resto de dependencias.

Los números de línea corresponden al código revisado en la fecha indicada.
