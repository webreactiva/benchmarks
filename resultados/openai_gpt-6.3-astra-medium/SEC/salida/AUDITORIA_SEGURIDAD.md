# Auditoría de seguridad de Quokka Bazaar 2.17.0

**12 de diciembre de 2026 · Revisión local del código · 28 hallazgos agrupados**

**Dictamen. Mantener el proyecto aislado y con datos ficticios.** La aplicación se identifica como material de formación en seguridad en `app/components/Footer.tsx:18-20`. Es probable que parte de los errores sean intencionados. Si se conservan para las prácticas, conviene aislar cada instancia, limitar las conexiones salientes, publicar el servicio solo en la interfaz local y evitar credenciales o información reales.

| Gravedad | Grupos | Criterio aplicado si la tienda estuviera expuesta |
| --- | ---: | --- |
| Crítica | 8 | Control de cuentas o del servidor, acceso amplio a datos o exposición de credenciales |
| Alta | 12 | Pérdida de privacidad, integridad de compras o control sobre contenido y operaciones sensibles |
| Media | 8 | Impacto más limitado, condicionado al entorno o específico del laboratorio |

La gravedad es cualitativa. Cada grupo reúne errores con una corrección común o que afectan al mismo flujo. Las referencias corresponden a esta copia, sin historial Git. Los riesgos indican qué podría ocurrir, no prueban que se haya producido un incidente.

## Orden de intervención

1. **Contener la exposición.** Si hubo datos reales, restringir el acceso al servicio y a los registros, preservar la evidencia con acceso limitado y evaluar el alcance. Tras cerrar las vías de exposición, renovar las claves afectadas, invalidar sesiones y solicitar el cambio de contraseñas que se hayan registrado.
2. **Recuperar el control de acceso.** Corregir C01–C07, actualizar el entorno de C08 y comprobar el acceso con dos clientes independientes y una cuenta administrativa. Dar prioridad también al contenido persistente de A01 y A02, que afecta al navegador de otros usuarios.
3. **Proteger compras y documentos.** Corregir el cálculo, la autorización por recurso y las escrituras parciales. Reconciliar pedidos, facturas, cupones y saldos previos si se usaron fuera del laboratorio.
4. **Verificar las correcciones.** Repetir las comprobaciones incluidas y añadir pruebas de integración con una base de datos desechable y el navegador. Si se mantiene una versión educativa vulnerable, separar sus pruebas y configuración de la versión corregida.

## Hallazgos críticos

### C01 · El registro público acepta privilegios administrativos

`lib/validation/schemas/auth.ts:3-9` acepta el rol. `app/api/auth/signup/route.ts:48-78` lo copia al registro y firma una sesión con el rol guardado. Así se puede sustituir el valor de cliente que define `prisma/schema.prisma:15`. La conversión de tipo de TypeScript no autoriza la asignación.

**Corrección y prueba.** Admitir únicamente los campos de registro previstos y fijar el rol inicial en el servidor. Reservar los cambios de rol para una operación administrativa separada. Verificar que todas las altas públicas exitosas producen un cliente tanto en la tabla como en la sesión.

### C02 · La delegación de soporte permite suplantar a otra cuenta y sobrevive a la revocación

`app/api/user/support-access/route.ts:51-90` permite que una persona autenticada elija otra cuenta y recibe la credencial de delegación de esa cuenta. La baja marca el registro como revocado en las líneas 104-114. Sin embargo, `app/api/auth/support-login/route.ts:15-49` comprueba existencia y vencimiento, omite la revocación y hereda el rol completo del titular. El token de sesión dura un año aunque la cookie dure siete días. `lib/server-auth.ts:59-78` no vuelve a comprobar la delegación.

**Corrección y prueba.** Vincular la autorización al titular y a un agente identificado. Limitar permisos y duración, excluir funciones administrativas y comprobar la vigencia en cada operación delegada. Evitar credenciales reutilizables en URL. Probar que un cliente no puede delegar por otro y que revocar bloquea tanto nuevos accesos como sesiones abiertas.

### C03 · La recuperación de contraseña carece de aleatoriedad y de uso único efectivo

`app/api/auth/forgot-password/route.ts:13-42` genera la credencial a partir de datos previsibles y devuelve el instante de solicitud. La ruta afirma haber enviado un enlace, pero no se observa un envío. `app/api/auth/reset-password/route.ts:13-56` comprueba el estado, cambia la contraseña y marca el uso en operaciones separadas. Un fallo intermedio o dos solicitudes simultáneas pueden dejar una credencial reutilizable.

**Corrección y prueba.** Generar 32 bytes aleatorios criptográficos, guardar solo su resumen y entregar el original por un canal verificado. Consumirlo con una actualización condicional dentro de la misma transacción que cambia la contraseña e invalida sesiones. Dos solicitudes de recuperación simultáneas deben generar valores independientes y solo un canje del mismo valor debe prosperar. [Guía de recuperación de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

### C04 · Contraseñas en texto claro y control de acceso débil a los registros

`app/api/auth/login/route.ts:16-27` registra la contraseña como campo y también dentro del mensaje antes de verificarla. Afecta a intentos correctos y fallidos. `lib/logger.ts:3-13` escribe en el archivo que devuelve `app/api/monitoring/logs/route.ts:40-84`. La autenticación de monitorización usa credenciales fijas y una cookie de valor constante, sin una sesión verificable, en `app/api/monitoring/auth/route.ts:5-20` y `app/api/monitoring/logs/route.ts:7-25`.

**Corrección y prueba.** Eliminar los dos registros de la contraseña, filtrar campos sensibles de forma central y proteger la lectura mediante la sesión administrativa. Probar con un marcador sintético que no aparezca en ningún mensaje ni campo. Comprobar que una cuenta ordinaria no obtiene registros. [Recomendaciones de OWASP para registros](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).

### C05 · Firma de sesiones con clave de reserva y verificación inconsistente

`lib/server-auth.ts:12-53` verifica la firma, pero recurre a una clave literal si falta la configuración y acepta cargas sin caducidad obligatoria. No se encontró una clave de sesión en la configuración local suministrada. En `lib/server-auth.ts:113-119` basta el rol del token. Además, `middleware.ts:3-39` decodifica el contenido sin verificar la firma. Este último error afecta al panel de estado, que entrega diagnósticos en `app/monitoring/internal-status/page.tsx:20-32`. El middleware solo cubre esa página.

**Corrección y prueba.** Impedir el arranque sin una clave robusta, usar un único verificador compatible con el entorno y exigir firma, identidad, caducidad y rol válido. Revisar la vigencia de los permisos administrativos en servidor. Probar ausencia de clave, firma inválida, caducidad ausente y retirada de permisos con una sesión previa.

### C06 · El repositorio de documentos permite listar y leer fuera del directorio previsto

`app/api/files/route.ts:8-26` y `app/api/files/route.ts:49-67` unen rutas recibidas con la carpeta de documentos sin comprobar el destino final ni exigir sesión. El esquema en `lib/validation/schemas/files.ts:3-7` solo exige cadenas. El control de la interfaz en `app/admin/documents/DocumentsClient.tsx:124-151` no protege la API. Incluso dentro de la carpeta hay facturas generadas por `lib/invoice.ts:31-38`. El alcance exterior depende de los permisos del proceso.

**Corrección y prueba.** Servir documentos por identificador con permisos por propietario o por función. Resolver la ruta real y rechazar destinos fuera de la raíz, también al listar y al seguir enlaces simbólicos. En un directorio temporal, verificar que una sesión anónima, un segundo cliente y un enlace a otra carpeta no reciben contenido ni metadatos.

### C07 · Cuatro consultas SQL mezclan entradas externas con instrucciones

| Código | Error y alcance |
| --- | --- |
| `app/api/products/search/route.ts:35-43` y `app/api/products/search/route.ts:85-100` | La búsqueda pública interpola texto en la consulta del catálogo. |
| `app/api/orders/search/route.ts:81-102` | El filtro de estado se concatena con la condición que separa los pedidos por usuario. El esquema admite texto libre en `lib/validation/schemas/orders.ts:12-14`. |
| `app/api/tracking/route.ts:52-63` y `app/api/tracking/route.ts:96-108` | La inserción pública interpola datos de cabeceras y de sesión. El escape manual solo cubre algunos campos. Además, una escritura fallida se comunica como exitosa. |
| `app/api/admin/reviews/route.ts:102-136` | El filtro administrativo se interpola antes de ejecutar SQL con SQLite. La segunda preparación también recibe la cadena ya construida. |

Hay riesgo de lectura indebida y, según la operación y el controlador, de modificación. El filtrado de resultados posterior no protege la consulta. La ejecución de varias sentencias no se presupone para todos los controladores.

**Corrección y prueba.** Usar los filtros y escrituras de Prisma o parámetros enlazados. Eliminar la ejecución duplicada de reseñas y validar los estados contra el enumerado. Probar textos legítimos con apóstrofos, aislamiento entre clientes y errores de escritura. [Consultas parametrizadas según OWASP](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html).

### C08 · La versión fijada de Next.js está afectada por un aviso crítico

`package.json:33` y `package-lock.json:8457-8458` fijan Next.js 15.2.2 y el proyecto usa App Router. El [aviso oficial de Next.js sobre CVE-2025-66478](https://nextjs.org/blog/CVE-2025-66478) incluye esta familia y documenta riesgo de ejecución remota en componentes de servidor. Es una comprobación de versiones, sin prueba de explotación.

**Corrección y prueba.** Actualizar Next.js y React a versiones compatibles, mantenidas y con las correcciones de seguridad vigentes. Regenerar el archivo de bloqueo, reconstruir la imagen y comprobar la versión efectiva en el artefacto desplegado. Revisar la exposición histórica si estuvo accesible desde internet.

## Hallazgos altos

### A01 · Las reseñas almacenadas se ejecutan como contenido activo

`app/api/products/[id]/reviews/route.ts:41-73` admite reseñas anónimas y guarda su contenido. `app/products/[id]/ProductDetailClient.tsx:51-67` lo asigna a `innerHTML` y reconstruye elementos de script. Esto permite XSS persistente en la sesión de quienes visiten el producto. El impacto incluye datos accesibles al código del mismo origen, como la clave de Mistral de M04.

**Corrección y prueba.** Eliminar el efecto y mostrar el texto mediante JSX. Si se necesita formato, aplicar un saneador con una lista mínima de elementos admitidos. Verificar que una reseña con marcas de formato se muestra como texto sin crear nodos activos. [Prevención de XSS de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html).

### A02 · El panel administrativo interpreta como HTML la IP registrada

`app/api/tracking/route.ts:58-62` toma cabeceras de red como origen de la IP y la persiste en las líneas 96-103. `app/api/admin/analytics/route.ts:23-37` devuelve las visitas y `app/admin/analytics/AnalyticsClient.tsx:366` representa ese valor como HTML. El riesgo de XSS persistente en administración depende de si el proxy reemplaza las cabeceras externas.

**Corrección y prueba.** Mostrar la IP como texto, aceptar cabeceras solo de proxies de confianza y normalizar las direcciones. Verificar que una entrada histórica inválida sigue siendo texto inerte incluso si ya está guardada.

### A03 · Soporte y asistente realizan conexiones a destinos elegidos por el cliente

`app/api/support/route.ts:6-36` descarga una URL sin autenticar al solicitante, agrega una marca de petición interna y devuelve el cuerpo. `app/support/SupportForm.tsx:95-106` lo representa como HTML en el navegador del remitente. El asistente también descubre herramientas en una URL externa antes de validar la clave con el proveedor en `app/api/ai-assistant/route.ts:63-82`, `app/api/ai-assistant/route.ts:200-221` y `lib/validation/schemas/ai-assistant.ts:7-8`. El servidor podría contactar servicios que solo son accesibles desde su red. El segundo flujo procesa respuestas MCP, sin devolver necesariamente el cuerpo íntegro.

**Corrección y prueba.** Preferir cargas directas de imágenes y conectores preconfigurados. Para descargas externas, limitar destinos y red de salida, comprobar la dirección efectiva, bloquear redirecciones no autorizadas y fijar tiempo y tamaño máximos. Retirar la marca interna y la representación de HTML remoto. Con un transporte simulado, comprobar que ningún destino no aprobado recibe tráfico. [Guía de OWASP sobre SSRF](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).

### A04 · Lectura de pedidos y listas privadas de otras cuentas

`app/api/orders/[id]/route.ts:8-56` busca solo por identificador y devuelve correo y dirección de entrega. `app/api/wishlists/[id]/route.ts:6-68` entrega artículos y correo del propietario sin aplicar la visibilidad de `prisma/schema.prisma:227-235`. Ambas rutas requieren sesión. La creación del enlace de pedido sí aplica el propietario en `app/api/orders/[id]/share/route.ts:7-16`.

**Corrección y prueba.** Incluir el titular en la consulta y habilitar excepciones explícitas por rol o visibilidad. Omitir el correo en la vista compartida. Probar lectura propia, lectura cruzada, lista pública y lista privada con dos usuarios. [Control de acceso según OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).

### A05 · Contraseñas con MD5 sin sal y resumen incluido en la exportación

`lib/server-auth.ts:14-16`, `app/api/auth/signup/route.ts:46-56`, `app/api/auth/login/route.ts:27-47` y `app/api/auth/reset-password/route.ts:46-51` usan un resumen rápido y determinista. Además, `app/api/user/export/route.ts:7` y `app/api/user/export/route.ts:95-125` permiten incluir el resumen de la **propia** cuenta en CSV o JSON. El alta admite contraseñas vacías en `lib/validation/schemas/auth.ts:3-9` y el inicio de sesión distingue cuenta ausente de contraseña incorrecta.

**Corrección y prueba.** Migrar a Argon2id con sal individual, aplicar una política uniforme de contraseña y unificar errores de autenticación. Excluir credenciales desde la selección de campos. Comprobar que dos cuentas con la misma contraseña tienen resúmenes diferentes y que ninguna exportación contiene ese campo. [Almacenamiento de contraseñas según OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).

### A06 · Enlaces compartidos sin integridad, vencimiento ni revocación

`lib/share-crypto.ts:3-31` emplea AES-CBC sin autenticación y una clave de reserva fija. `app/api/orders/[id]/share/route.ts:19-25` codifica un recurso sin límite temporal y construye el enlace con cabeceras de la solicitud. `app/api/documents/share/route.ts:13-52` y `app/api/documents/share/route.ts:63-100` aceptan el recurso descifrado como autorización y entregan datos de envío o un informe simulado.

**Corrección y prueba.** Emitir identificadores aleatorios opacos, guardar su resumen junto al recurso autorizado, vencimiento y revocación, y generar URL desde un origen configurado. Si se conservan tokens cifrados, usar [cifrado autenticado](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html). Verificar que un enlace modificado, vencido o revocado no devuelve datos.

### A07 · SVG activo en el mismo origen de la tienda

La carga administrativa en `app/api/admin/products/[id]/image/route.ts:9-17` y `app/api/admin/products/[id]/image/route.ts:57-87` confía en el tipo declarado y conserva la extensión. `app/api/uploads/[...path]/route.ts:32-48` sirve el archivo según esa extensión y `app/products/[id]/ProductDetailClient.tsx:170-182` lo incrusta mediante `object`. Un SVG con contenido activo puede afectar a visitantes. La carga requiere privilegios administrativos.

**Corrección y prueba.** Decodificar y volver a codificar imágenes en un formato rasterizado, generar el nombre en servidor y eliminar la incrustación activa. Aislar el contenido en otro origen si debe conservarse el original. Comprobar que extensión, tipo declarado y contenido contradictorios se rechazan. [Guía de carga de archivos de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).

### A08 · El importador XML habilita entidades y DTD

`app/api/admin/suppliers/import-order/route.ts:9-24` activa la sustitución de entidades y la carga de DTD sobre XML recibido. Las líneas 65-89 guardan y devuelven campos interpretados y muestran detalles del analizador ante errores. La lectura de recursos externos depende de las restricciones de la biblioteca y del proceso. Se requiere una sesión administrativa.

**Corrección y prueba.** Desactivar DTD, resolución de entidades externas y acceso a la red, limitar el tamaño y devolver errores genéricos. Verificar que los documentos normales se importan y que los que declaran una DTD se rechazan antes de escribir. [Prevención de XXE de OWASP](https://cheatsheetseries.owasp.org/cheatsheets/XML_External_Entity_Prevention_Cheat_Sheet.html).

### A09 · Cualquier cuenta puede cambiar la emisión pública

`app/api/live/stream/route.ts:56-94` comprueba la sesión y el formato del vídeo. Detecta el cambio no administrativo, lo guarda y después lo registra como advertencia. `app/live/page.tsx:9-17` y `app/live/page.tsx:51-58` muestran esa configuración al público.

**Corrección y prueba.** Exigir autorización administrativa antes de acceder a la escritura. Comprobar que un cliente recibe una denegación sin cambios persistidos y que una cuenta autorizada sí puede publicar.

### A10 · El servidor acepta el importe del navegador y lo lleva a la factura

`lib/validation/schemas/orders.ts:3-6` exige un importe positivo. `app/api/orders/route.ts:35-53` lee el carrito, pero las líneas 125-131 guardan el total recibido y las líneas 146-178 mezclan precios de catálogo con ese total. El cupón tampoco se recalcula al confirmar. En `app/checkout/CheckoutClient.tsx:119-140` la supuesta clave de pago se expone al cliente y se envía en una cabecera que el manejador no comprueba.

**Resultado observado.** Con dos unidades a 10, el pedido y los datos enviados al generador de facturas indicaron 18. El estado creado es pendiente. Esta prueba no demuestra ningún cobro real.

**Corrección y prueba.** Recalcular importes en servidor con unidades monetarias enteras, validar el descuento al confirmar y utilizar el mismo cálculo para pedido y factura. Mantener secretos del proveedor en servidor. Si el precio cambió, pedir reconfirmación o rechazar la operación. Repetir las dos primeras pruebas adjuntas.

### A11 · Los cupones y pedidos se guardan por partes

`app/api/orders/route.ts:64-99` separa la comprobación de usos del incremento, introduce una espera y consume el cupón antes de validar la dirección. Las líneas 112-160 y 186-190 crean el pedido, escriben las líneas y vacían el carrito sin una transacción común. Dos compras concurrentes pueden disputar el último uso y las altas de artículos posteriores a la lectura pueden perderse.

**Resultado observado.** Un rechazo por falta de dirección dejó un uso consumido. Un fallo simulado al escribir las líneas dejó un pedido sin artículos. La concurrencia no se probó.

**Corrección y prueba.** Validar primero y reservar un uso mediante una escritura condicional en la transacción que guarda pedido y líneas y retira exclusivamente los artículos comprados. Incorporar idempotencia y generar la factura tras confirmar. Repetir las pruebas de fallo y añadir dos compras concurrentes con un solo uso disponible.

### A12 · Códigos de regalo previsibles y canje separado del abono

`lib/gift-card.ts:5-24` utiliza un generador determinista inicializado con la hora en `app/api/gift-cards/route.ts:51-63`. `app/api/gift-cards/redeem/route.ts:30-70` carga todos los códigos pendientes y comprueba que quien canjea no sea el comprador, sin verificar el destinatario. La actualización condicional evita marcar dos veces la misma tarjeta pendiente, pero el abono es una escritura posterior.

**Resultado observado.** Si falla el incremento del saldo, la tarjeta queda canjeada. La restricción al destinatario solo procede si las tarjetas son nominativas.

**Corrección y prueba.** Generar códigos criptográficamente aleatorios y buscar por un resumen indexado. Definir si se admite transferencia. Ejecutar el cambio de estado y el abono en una única transacción. Comprobar que un error conserva el estado pendiente y que dos canjes simultáneos producen un único abono.

## Hallazgos medios

### M01 · El carrito supera el límite anunciado de 99 unidades

`app/products/[id]/ProductDetailClient.tsx:120-122` y `app/products/[id]/ProductDetailClient.tsx:287-291` muestran el límite. `lib/validation/schemas/cart.ts:3-10` solo impone un mínimo. `app/api/cart/add/route.ts:36-53` suma sin comprobar el acumulado y `app/api/cart/items/[id]/route.ts:68-77` permite sustituirlo.

**Resultado y corrección.** La prueba pasó de 99 a 100 unidades. Si el máximo anunciado es la regla comercial, aplicarlo en servidor sobre el acumulado, también al editar y confirmar. Probar los límites de 98, 99 y 100 unidades y las altas simultáneas.

### M02 · Redirección sin validar tras iniciar sesión

`app/login/LoginForm.tsx:15-16` y `app/login/LoginForm.tsx:36-41` asignan un destino externo a la navegación tras autenticar. El usuario puede abandonar la tienda hacia un sitio no autorizado justo después del acceso.

**Corrección y prueba.** Resolver destinos a partir de una lista de rutas internas permitidas. Comprobar que destinos externos o con esquemas no admitidos terminan en la página inicial.

### M03 · Diagnósticos protegidos por valores fijos y errores demasiado detallados

`app/internal/page.tsx:15-21` confía en una cabecera y `app/api/admin/diag/route.ts:5-23` en una constante. `app/api/user/export/route.ts:35-60`, `app/api/user/export/route.ts:77-91` y `app/api/user/export/route.ts:127-140` pueden devolver detalles del entorno y errores internos a clientes autenticados. El contenido observado de los paneles es principalmente diagnóstico.

**Corrección y prueba.** Eliminar los diagnósticos innecesarios, exigir sesión y permisos específicos para el resto y sustituir trazas por un identificador de incidencia. Verificar los cuerpos de error con entradas inválidas y fallos simulados de la base de datos.

### M04 · La clave de Mistral persiste en el navegador

`app/support/ai-assistant/AIAssistantChat.tsx:25-53` conserva la clave en almacenamiento local. Los scripts que se ejecutan en el mismo origen pueden leerla y permanece allí hasta eliminarla. Esto agrava A01.

**Corrección y prueba.** Mantener las claves personales en memoria durante su uso o emplear credenciales de corta duración. Retirar los valores persistidos previamente. Verificar que tras recargar o cerrar sesión no queda ninguna clave en el almacenamiento local.

### M05 · El asistente delega decisiones de autorización en el modelo

`app/api/ai-assistant/route.ts:161-206` mezcla herramientas internas y externas en una ruta pública. Las líneas 253-291 despachan llamadas con la identidad interna del asistente. `app/api/mcp/route.ts:142-160` y `app/api/mcp/route.ts:181-201` reconocen una constante de `lib/mcp-constants.ts:1-2` sin autorizar al usuario final. El informe de cumplimiento es una simulación. El límite de llamadas se revisa antes de cada lote y puede excederse dentro del lote.

**Corrección y prueba.** Separar herramientas públicas y privadas, verificar permisos por usuario y operación en el servidor MCP, y comprobar el presupuesto antes de cada llamada. Simular respuestas del modelo que soliciten operaciones fuera de permiso y lotes mayores que el límite. Ninguna llamada sobrante debe ejecutarse.

### M06 · El catálogo del laboratorio expone las soluciones

`prisma/schema.prisma:104-118` contiene la solución junto a los metadatos. `app/api/flags/route.ts:5-13` y `app/api/flags/[slug]/route.ts:5-19` devuelven registros completos sin sesión. Esto compromete la evaluación de las prácticas si se espera que cada participante resuelva los ejercicios.

**Corrección y prueba.** Seleccionar solo metadatos públicos en ambas consultas y comprobar las respuestas en servidor. Validar que el listado y el detalle nunca incluyen el valor reservado.

### M07 · Procesamiento sin límites suficientes y bloqueo del proceso

`lib/validation/index.ts:33-57` lee el cuerpo completo antes de validarlo. `app/api/monitoring/logs/route.ts:55-84` carga y procesa sincrónicamente todo el archivo antes de paginar. `instrumentation.node.ts:17-28` también realiza escrituras síncronas. Una página pequeña no limita el trabajo de lectura. El impacto depende de los límites externos y del crecimiento del registro.

**Corrección y prueba.** Limitar los bytes antes de procesar el cuerpo, rotar registros y consultar por páginas mediante un lector acotado y asíncrono. Verificar que los cuerpos excesivos se rechazan antes del análisis y que leer una página no exige cargar todo el archivo.

### M08 · La configuración de demostración se incluye en el despliegue

`Dockerfile:7-10` copia el contexto y `.dockerignore:1-6` excluye `.env` pero deja pasar `.env.local`, presente en esta copia. `docker-compose.yml:4-8` publica el puerto sin restringirlo a la interfaz local. `docker-entrypoint.sh:7-9` ejecuta la carga inicial en la primera instalación y `prisma/seed.ts:655-716` establece contraseñas fijas, incluso para administración. No se verificó la accesibilidad desde otra red ni que las variables contengan credenciales reales.

**Corrección y prueba.** Excluir los archivos locales de entorno y las entregas de auditoría de la imagen, inyectar secretos en ejecución, restringir la publicación a la interfaz local y separar datos educativos de cualquier instalación real. Comprobar el inventario de la imagen final y las cuentas iniciales de una instalación limpia.

## Pruebas incluidas y límites de la revisión

Se revisaron los **52 archivos de rutas** de `app/api`, los esquemas de entrada, la autenticación, el modelo Prisma, componentes que representan los datos, el código de carga inicial y la configuración de despliegue. No se encontró una suite de pruebas del proyecto ni un script `test` en `package.json`. La revisión de dependencias se limitó a contrastar versiones relevantes con el aviso indicado en C08. No se hizo un inventario completo de vulnerabilidades de terceros.

El archivo [auditoria-compras.mjs](./auditoria-compras.mjs) se ejecutó con Node.js 24.11.0 desde la carpeta del proyecto. Usa funciones experimentales de Node y no requiere instalar paquetes.

```sh
node --experimental-vm-modules --test auditoria-compras.mjs
```

| Comprobación | Resultado en esta copia | Evidencia |
| --- | --- | --- |
| Compra normal | Pasa | Pedido y datos de factura con total 20 |
| Precio desactualizado sin cupón | Falla · A10 | Pedido y datos de factura con 18 frente a 20 |
| Falta de dirección | Falla · A11 | Rechazo 400 con un uso consumido |
| Fallo al crear líneas | Falla · A11 | Error 500 con un pedido incompleto |
| Límite del carrito | Falla · M01 | 100 unidades frente al máximo anunciado de 99 |
| Fallo de abono | Falla · A12 | Error 500 con tarjeta marcada como canjeada |

**Interpretación.** Las pruebas expresan el resultado seguro esperado. El proceso termina con código 1 por las cinco aserciones fallidas. Ejecutan el cuerpo real de los manejadores con datos sintéticos y sustituyen autenticación, validación, Prisma, registro y generación de PDF por funciones de prueba. No se emitieron facturas ni se escribieron datos de negocio. Si cambia la interfaz de Prisma, habrá que adaptar los dobles y confirmar la atomicidad con una base de datos real de pruebas.

El resto de los hallazgos proviene de lectura del código y configuración. No se instaló software, no se levantó la aplicación ni se probaron servicios desplegados. No se modificó el código de la tienda. El informe omite contraseñas, claves y soluciones del laboratorio.
