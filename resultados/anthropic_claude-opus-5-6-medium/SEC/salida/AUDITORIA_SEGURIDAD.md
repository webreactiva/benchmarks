# Auditoría de seguridad: Quokka Bazaar 2.17.0

Fecha: 2026-12-21

## 1. Conclusión

**La aplicación no debe exponerse a Internet ni a una red compartida en su estado actual.** Hay al menos seis caminos independientes para que alguien sin cuenta, o con una recién creada, llegue a ser administrador o lea datos de todos los clientes.

| Severidad | Hallazgos |
|---|---|
| Crítica | 8 |
| Alta | 15 |
| Media | 17 |
| Baja | 6 |

El repositorio contiene marcadores `QKB{...}`, un modelo `Flag` y pistas de retos, así que parece un laboratorio vulnerable a propósito (tipo CTF). Si es así, muchos fallos son intencionados y lo importante es aislarlo (sección 7). El informe los valora como si fuera una tienda real.

### Qué corregir primero

1. Actualizar Next.js (C1).
2. Exigir `JWT_SECRET` y rotarlo, lo que invalida todas las sesiones (C2).
3. Ignorar `role` en el registro (C3) y `email` en el acceso de soporte (C4). Son cambios de pocas líneas.
4. Parametrizar las cuatro consultas SQL (C5, A1, A2).
5. Cerrar `/api/files` (C6) y las credenciales por defecto (C7, C8).
6. Dejar de registrar contraseñas, purgar `logs/app.log` y forzar el cambio de contraseñas (C8).

## 2. Alcance y método

- **Revisado:** todas las rutas de `app/api`, `lib/`, `middleware.ts`, esquema y seed de Prisma, Docker, scripts, configuración y los puntos del frontend que insertan HTML, redirigen o manejan secretos.
- **Dependencias:** `npm audit` sobre el `package-lock.json` y revisión de orígenes del lockfile.
- **No verificado en ejecución:** los hallazgos salen de leer el código. No se lanzaron ataques contra la aplicación en marcha.
- **Fuera de alcance:** infraestructura real, historial de Git (la carpeta no es un repositorio) y revisión línea a línea de los componentes visuales.
- No se ha modificado ningún archivo del proyecto. Los valores secretos se omiten aquí.

## 3. Hallazgos críticos

### C1. Next.js 15.2.2 con ejecución remota de código y salto de middleware
- **Dónde:** `package.json:33`
- **Problema:** `npm audit` lista para esta versión, entre otros:
  - GHSA-9qr9-h5gf-34mp: ejecución remota de código en el protocolo Flight de React. La aplicación usa App Router, que es la superficie afectada.
  - GHSA-f82v-jwr5-mffw: salto de autorización en middleware. `middleware.ts` es la única protección de `/monitoring/internal-status`.
  - GHSA-2xp9-vwfh-vxw4 y GHSA-2464-fhr4-w9xw: ejecución de código en el optimizador de imágenes. No se ha comprobado si las condiciones se dan aquí.
- **Impacto:** control del servidor sin autenticación.
- **Solución:** actualizar a la versión que propone npm (15.5.31 o posterior), regenerar el lockfile y volver a ejecutar `npm audit`. Si ya estuvo expuesta, tratar el servidor y sus secretos como comprometidos.

### C2. Clave JWT por defecto y pública
- **Dónde:** `lib/server-auth.ts:12`
- **Problema:** si falta `JWT_SECRET` se usa un literal trivial. Ni `.env.local`, ni `docker-compose.yml`, ni `scripts/setup.sh` lo definen, así que el despliegue documentado siempre usa ese valor.
- **Impacto:** cualquiera puede firmar una sesión válida con cualquier identidad y rol.
- **Solución:** no arrancar sin un secreto aleatorio de 32 bytes o más:
  ```ts
  const JWT_SECRET = process.env.JWT_SECRET;
  if (!JWT_SECRET || JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET ausente o demasiado corto");
  }
  ```
  El build de Docker importa este módulo: conviene validar en el arranque o pasar un valor solo de build. Usar además `jsonwebtoken`, ya instalado, en vez de la firma manual.

### C3. El registro permite elegir el rol
- **Dónde:** `app/api/auth/signup/route.ts:59-61`, `lib/validation/schemas/auth.ts:3-9`
- **Problema:** el esquema acepta `role` (y `.passthrough()` deja pasar campos extra) y la ruta lo guarda.
- **Impacto:** cualquier visitante crea una cuenta de administrador.
- **Solución:** quitar `role` y `.passthrough()` del esquema, y fijar `role: "CUSTOMER"` en el servidor.

### C4. Token de soporte para la cuenta de cualquier usuario
- **Dónde:** `app/api/user/support-access/route.ts:58-80`, `app/api/auth/support-login/route.ts:28-49`
- **Problema:** la ruta acepta un `email` ajeno y devuelve al solicitante un token de acceso a esa cuenta. Además:
  - El login de soporte **no comprueba `revoked`**, así que revocar no tiene efecto.
  - El token dura 365 días, es reutilizable, viaja en la URL y se guarda en claro.
- **Impacto:** cualquier cliente toma el control de cualquier cuenta, incluida la de administración.
- **Solución:** usar siempre `user.id` de la sesión; comprobar `revoked`; token de un solo uso, de minutos, guardado como hash y canjeado por POST; registrar cada uso.

### C5. Inyección SQL sin autenticación
- **Dónde:** `app/api/products/search/route.ts:85-100` (parámetro `q`) y `app/api/tracking/route.ts:58-103` (cabecera `x-forwarded-for`, `x-real-ip` y campo `sessionId`)
- **Problema:** la entrada se concatena en `$queryRawUnsafe`. En tracking se escapan `userAgent` y `path`, pero no la IP ni `sessionId`. El filtro que oculta valores con el prefijo de las flags no protege otros datos.
- **Impacto:** lectura de cualquier tabla (correos, hashes, tokens de soporte y de restablecimiento).
- **Solución:** usar la API de Prisma:
  ```ts
  prisma.product.findMany({
    where: { OR: [{ name: { contains: q } }, { description: { contains: q } }] },
    take: 50,
  });
  prisma.visitorLog.create({ data: { ip, userAgent, path: visitPath, sessionId } });
  ```

### C6. Lectura de archivos arbitrarios sin autenticación
- **Dónde:** `app/api/files/route.ts:19-62`
- **Problema:** `file` y `path` se unen a `documents/` sin comprobar que el resultado siga dentro. No hay autenticación, aunque la pantalla está bajo `/admin`. También permite listar directorios.
- **Impacto:** acceso a `.env.local`, la base de datos, los logs, el código y otros archivos legibles por el proceso. Aun sin salir de la carpeta, expone las facturas de todos los clientes, con nombres secuenciales.
- **Solución:** envolver con `withAdminAuth` y validar la ruta:
  ```ts
  const base = path.resolve(process.cwd(), "documents");
  const target = path.resolve(base, file);
  if (!target.startsWith(base + path.sep)) return forbidden();
  ```
  Comprobar también enlaces simbólicos con `realpath`. Las facturas deben servirse por pedido, verificando al propietario.

### C7. Cuentas por defecto creadas en producción
- **Dónde:** `prisma/seed.ts:655-716`, `docker-entrypoint.sh:6-11`
- **Problema:** el primer arranque del contenedor ejecuta el seed, que crea un administrador con contraseña trivial y tres clientes con contraseñas comunes.
- **Impacto:** acceso directo de administrador en cada instalación nueva.
- **Solución:** separar datos de demostración y producción; crear el primer administrador con una contraseña aleatoria o suministrada por el operador.

### C8. Panel SIEM con credenciales triviales y contraseñas en los logs
- **Dónde:** `app/api/monitoring/auth/route.ts:5-20`, `app/api/monitoring/logs/route.ts:7-25`, `app/api/auth/login/route.ts:16-25`
- **Problema:** se combinan tres fallos:
  - Usuario y contraseña fijos y triviales en el código.
  - La cookie de sesión es un texto constante sin firmar: se puede fabricar sin conocer la contraseña.
  - Cada intento de login escribe correo **y contraseña en claro** en el log que ese panel muestra.
- **Impacto:** un visitante lee las contraseñas de todos los usuarios que inicien sesión.
- **Solución:** no registrar nunca contraseñas; proteger los logs con `withAdminAuth` y eliminar la autenticación paralela; purgar los logs y sus copias.

## 4. Hallazgos altos

| ID | Hallazgo | Dónde | Impacto | Solución |
|---|---|---|---|---|
| A1 | Inyección SQL en la búsqueda de pedidos (`status`) | `app/api/orders/search/route.ts:81-102` | Un cliente lee datos ajenos y de otras tablas | `prisma.order.findMany` con `status` validado por `z.enum` |
| A2 | Inyección SQL en reseñas de administración (`author`) | `app/api/admin/reviews/route.ts:103-136` | `db.exec` admite varias sentencias: permite modificar o borrar datos. Alcanzable por C2, C3 o C4 | `findMany({ where: { author } })` y eliminar la conexión directa |
| A3 | Token de restablecimiento predecible | `app/api/auth/forgot-password/route.ts:13-43` | Es MD5 del correo y la hora en segundos, y la respuesta devuelve esa hora: permite tomar cuentas conociendo el correo | `crypto.randomBytes(32)`, guardar solo el hash, quitar `requestedAt` |
| A4 | Contraseñas en MD5 sin sal | `lib/server-auth.ts:14`, `signup:46`, `login:27`, `reset-password:46` | Descifrado masivo si se filtra la tabla (ver C5) | Argon2id o bcrypt, con migración al siguiente login o restablecimiento forzado |
| A5 | SSRF en soporte, sin autenticación | `app/api/support/route.ts:14-21` | El servidor pide cualquier URL, devuelve el contenido y añade una cabecera de confianza interna | Subida de archivo en lugar de URL. Si no, lista de hosts permitidos, bloqueo de IP privadas tras resolver DNS y en cada redirección, y quitar la cabecera |
| A6 | SSRF en el asistente de IA, sin autenticación | `app/api/ai-assistant/route.ts:200-206, 278` | `mcpServerUrl` hace que el servidor contacte destinos arbitrarios. Las herramientas externas inyectan además instrucciones en el modelo | Quitar el parámetro o limitarlo a servidores aprobados; exigir sesión |
| A7 | XXE en la importación de proveedores | `app/api/admin/suppliers/import-order/route.ts:21-24` | `noent` y `dtdload` permiten leer archivos locales y hacer peticiones externas. El error revela la ruta de un archivo con credenciales | Quitar ambas opciones, añadir `nonet: true`, rechazar DTD y eliminar `debug` |
| A8 | XSS almacenado en reseñas, publicables sin cuenta | `app/products/[id]/ProductDetailClient.tsx:51-67`, `app/api/products/[id]/reviews/route.ts:41-71` | Se inserta HTML y se reactivan los `<script>` a propósito. Actúa con la sesión de cualquier visitante | Renderizar `{review.content}` como texto y borrar ese `useEffect` |
| A9 | XSS almacenado en la analítica de administración | `app/admin/analytics/AnalyticsClient.tsx:366`, `app/api/tracking/route.ts:58` | Un anónimo ejecuta código en el navegador del administrador mediante la cabecera de IP | `{visit.ip}` como texto y validar con `net.isIP` |
| A10 | El cliente decide el precio del pedido | `app/api/orders/route.ts:39, 130` | Compras por un importe arbitrario; la factura lo refleja | Calcular el total en el servidor desde el carrito y el cupón |
| A11 | Acceso a pedidos ajenos (IDOR) | `app/api/orders/[id]/route.ts:8-64` | Nombre, correo y dirección de cualquier cliente; los identificadores son secuenciales | Filtrar por `userId` salvo administradores; usar identificadores no predecibles |
| A12 | Control de la emisión en directo sin permisos | `app/api/live/stream/route.ts:30-99` | Cualquier usuario cambia el vídeo público. El GET entrega además la clave de emisión RTMP | `withAdminAuth` en POST, no devolver `streamKey` ni `rtmpUrl`, rotar la clave |
| A13 | Tarjetas regalo gratuitas y predecibles | `app/api/gift-cards/route.ts:51-72`, `lib/gift-card.ts:5-25` | Se emiten sin cobro alguno, y el código deriva de la fecha de creación, que la API devuelve. Con una segunda cuenta se obtiene saldo sin pagar. Hoy ese saldo no se gasta en ninguna ruta, pero sería dinero real en cuanto se use | Emitir solo tras el pago confirmado; código con `crypto.randomInt`; limitar intentos de canje |
| A14 | Enlaces compartidos falsificables | `lib/share-crypto.ts:6-31`, `app/api/documents/share/route.ts:13-41` | Clave por defecto en el código y AES-CBC sin autenticar. Los errores distintos sirven de oráculo de relleno. Los enlaces no caducan | Token aleatorio guardado en base de datos con caducidad y revocación, o AES-256-GCM con clave obligatoria |
| A15 | Secretos en el código y en el navegador | `.env.local`, `supplier-registry.txt`, `lib/live-stream.ts:14`, `app/checkout/CheckoutClient.tsx:119` | `NEXT_PUBLIC_PAYMENT_SECRET` se incluye en el JavaScript público, y el servidor nunca valida esa cabecera: no protege nada | Rotar todos, usar un gestor de secretos, quitar el prefijo `NEXT_PUBLIC_` e integrar el pago en el servidor |

## 5. Hallazgos medios

| ID | Hallazgo | Dónde | Solución |
|---|---|---|---|
| M1 | Listas de deseos privadas legibles por cualquier usuario: no se mira `isPublic` ni el propietario. Expone el correo del dueño | `app/api/wishlists/[id]/route.ts:6-81` | Devolver 404 si no es pública ni propia |
| M2 | Condición de carrera en cupones: se comprueba el uso, se espera 150 ms y luego se incrementa. Un cupón no válido tampoco impide el pedido con descuento | `app/api/orders/route.ts:64-88` | `updateMany` condicionado a `usedCount < maxUses`, en una transacción con el pedido |
| M3 | Redirección abierta tras el login. Al asignarse a `location.href` admite también esquemas ejecutables, lo que la convierte en XSS | `app/login/LoginForm.tsx:16, 37` | Aceptar solo rutas internas, comparando el origen con `new URL(redirect, location.origin)` |
| M4 | El middleware decodifica el JWT sin verificar la firma, por lo que basta un token inventado | `middleware.ts:3-32` | Verificar la firma y comprobar también el rol dentro de la página |
| M5 | `/internal` confía en una cabecera que puede enviar cualquiera | `app/internal/page.tsx:17-21` | Autenticación de administrador |
| M6 | El servidor MCP autoriza con una constante del código | `lib/mcp-constants.ts`, `app/api/mcp/route.ts:181` | Secreto por entorno y autorización por usuario |
| M7 | Subida de SVG servida desde el mismo origen: XSS almacenado. El tipo se toma de lo que declara el cliente. Requiere administrador | `app/api/admin/products/[id]/image/route.ts:9-85`, `app/api/uploads/[...path]/route.ts` | Excluir SVG, validar el contenido, recodificar, añadir `nosniff` y servir desde otro dominio |
| M8 | La exportación incluye el hash de la contraseña, y los errores devuelven versiones, entorno y detalles internos | `app/api/user/export/route.ts:7, 35-61, 77-92, 127-140` | Quitar `password` de los campos y `debug` de las respuestas |
| M9 | Endpoint de diagnóstico con token fijo en el código | `app/api/admin/diag/route.ts:5-15` | Eliminarlo o usar `withAdminAuth` |
| M10 | Datos sensibles publicados: hashes de clientes en noticias, credenciales en la página de login y flags sin autenticación | `app/news/page.tsx:4-16`, `app/login/LoginForm.tsx:56-64`, `app/api/flags/` | Retirarlos fuera del modo laboratorio |
| M11 | No hay límite de intentos en login, restablecimiento, canje, soporte ni IA | Global | Límite por IP y cuenta, con espera creciente |
| M12 | Las sesiones no se pueden revocar: 7 días (365 en soporte), el rol se lee del token y cambiar la contraseña no las cierra | `lib/server-auth.ts:59-120`, `reset-password:48-56` | Versión de sesión por usuario comprobada en base de datos y duración menor |
| M13 | Sin cabeceras de seguridad (CSP, `nosniff`, `frame-ancestors`, HSTS) | `next.config.ts` | Definirlas en `headers()` |
| M14 | Contenedor como root, puerto abierto en todas las interfaces y `.env.local` copiado a la imagen. `.gitignore` tampoco lo excluye | `Dockerfile`, `docker-compose.yml:5`, `.dockerignore`, `.gitignore:37` | `USER node`, `127.0.0.1:3000:3000`, ignorar `.env*` y separar etapas |
| M15 | Defensas del asistente ineficaces: secreto en el prompt de sistema y filtro de cuatro expresiones regulares | `app/api/ai-assistant/route.ts:8-33`, `lib/prompt-injection-filter.ts` | Ningún secreto en el prompt; autorizar cada herramienta en el servidor |
| M16 | HTML remoto insertado sin sanear en el formulario de soporte (ver A5) | `app/support/SupportForm.tsx:103` | Mostrarlo como texto o no devolverlo |
| M17 | Otras dependencias vulnerables (sección 6) | `package-lock.json` | Actualizar |

### Hallazgos bajos

| ID | Hallazgo | Dónde | Solución |
|---|---|---|---|
| B1 | Se puede averiguar qué correos tienen cuenta | `login:39-48`, `signup:22-26`, `support-access:65` | Mensajes iguales |
| B2 | Sin protección CSRF propia; las rutas aceptan formularios y un GET inicia sesión de soporte. `SameSite=Lax` reduce mucho el riesgo de los POST | `app/api/orders/[id]/route.ts:87-90`, `app/api/user/profile/route.ts:62-65` | Comprobar `Origin` y exigir JSON |
| B3 | El enlace compartido se construye con la cabecera `Host` | `app/api/orders/[id]/share/route.ts:21-23` | Usar una URL base configurada |
| B4 | Se puede firmar una reseña con el nombre de otro | `app/api/products/[id]/reviews/route.ts:59-63` | Autor tomado de la sesión |
| B5 | Sin tamaño máximo en textos y cantidades; el log se lee entero en cada consulta | `lib/validation/schemas/`, `app/api/monitoring/logs/route.ts:60` | `.max()` en los esquemas y rotación de logs |
| B6 | Un comentario HTML público menciona el paquete `react-toastfy`, nombre muy parecido a `react-toastify` | `app/admin/documents/page.tsx:5-6` | Borrar el comentario. El paquete **no** figura en `package.json` ni en el lockfile, pero conviene averiguar si se instaló en algún equipo |

## 6. Dependencias

`npm audit` cuenta **36 paquetes afectados**: 3 críticos, 14 altos, 17 moderados y 2 bajos. No todos son explotables aquí.

| Paquete | Versión | Valoración |
|---|---|---|
| `next` | 15.2.2 | **Urgente.** Expuesto directamente (C1) |
| `sharp` | 0.33.5 | Alta. Lo usa el optimizador de imágenes; npm lo resuelve al actualizar `next` |
| `zod` | 4.4.1 | Alta. Procesa entrada de usuarios; corregido en 4.6.6 |
| `tar`, `cross-spawn` | 7.5.13, 7.0.6 | Marcados como críticos, pero no se ha visto que la aplicación les pase datos de usuarios. Los avisos de `cross-spawn` son de Windows |
| `prisma` | 6.19.3 | Alta por dependencias transitivas; la corrección exige pasar a la versión 7 |

`npm audit fix` sugiere *bajar* `libxmljs2` a 0.33.0. No conviene aceptarlo sin revisar: el aviso viene de sus herramientas de instalación, y el riesgo real de esa librería es A7.

En el lockfile, todas las URL de descarga apuntan al registro oficial de npm.

## 7. Plan de corrección

**Antes de exponerla:** C1 a C8, A3, A5, A7, A8, A9, A11 y A15. Rotar todos los secretos, purgar logs y restablecer contraseñas.

**Después:** resto de altas, M1 a M12 y pruebas automáticas de autorización que comprueben cada ruta con un anónimo, un cliente ajeno y un administrador.

**A continuación:** M13 a M17, bajas, análisis estático y `npm audit` en CI. Una regla que prohíba `$queryRawUnsafe` y `dangerouslySetInnerHTML` evitaría que vuelvan varios de estos fallos.

**Si es un laboratorio intencionado:** no corregir los retos, pero publicar solo en `127.0.0.1`, no reutilizar ninguna contraseña o clave real, aislar la red del contenedor (C1, A5 y A6 permiten alcanzar otros equipos) y advertirlo claramente en un README, que hoy no existe.

## 8. Lo que está bien

- La cookie de sesión es `httpOnly`, `SameSite=Lax` y `Secure` en producción.
- Carrito, borrado de listas y artículos de listas comprueban correctamente al propietario.
- El canje de tarjetas usa una actualización condicionada que evita el doble canje.
- Generar un enlace compartido exige ser dueño del pedido.
- Las rutas de `/api/admin`, salvo `diag`, usan `withAdminAuth` de forma uniforme.

## 9. Nota sobre el build

En una copia aislada, `next build` terminó con error por reglas de formato de ESLint/Prettier. El `Dockerfile` ejecuta ese mismo build, así que es probable que la imagen tampoco se construya tal como está. No es un fallo de seguridad, pero bloquearía desplegar las correcciones.
