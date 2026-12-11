# Auditoría de seguridad de Quokka Bazaar 2.17.0

12 de diciembre de 2026 · Revisión estática defensiva de la copia local

**Recomendación de despliegue.** Mantener esta versión aislada de Internet y de datos reales. Hay 4 hallazgos críticos, 5 altos y 2 medios. La prioridad supone un comercio público con la configuración suministrada. Si el proyecto se usa como laboratorio, conservar los ejercicios en un entorno desechable y sin credenciales compartidas.

## Si ya se ha utilizado con datos reales

1. Restringir el acceso al servicio y a los registros, incluidas las copias enviadas a terceros. Preservar evidencia con acceso limitado. Determinar qué versiones se desplegaron y durante qué periodo. La revisión no demuestra que haya habido intrusión.
2. Actualizar el entorno, retirar las cuentas de prueba, dejar de registrar contraseñas y corregir la recuperación de cuentas antes de pedir cambios de contraseña.
3. Desde un entorno limpio, rotar las claves expuestas, invalidar sesiones y enlaces pendientes, y exigir el cambio de contraseñas afectadas. Revisar los accesos administrativos y a los registros. Aplicar la política de retención y evaluar las obligaciones de notificación.
4. Conciliar los importes de pedidos con el catálogo histórico, descuentos y cobros del proveedor. Investigar diferencias antes de procesar pedidos pendientes.

## Hallazgos críticos

### C1 · Versión afectada de Next.js

`package-lock.json:8457` fija Next.js 15.2.2. El proyecto utiliza App Router y componentes de servidor, como `app/monitoring/internal-status/page.tsx:20`. El [aviso de Next.js para CVE-2025-66478](https://nextjs.org/blog/CVE-2025-66478) documenta riesgo de ejecución remota en esta configuración y señala 15.2.6 como primera corrección de esa rama para este fallo.

**Corrección y cierre.** Migrar Next.js, React y React DOM a versiones compatibles con soporte y parches vigentes. Regenerar el archivo de bloqueo y reconstruir la imagen. Verificar las versiones dentro de la imagen final frente a avisos actuales y ejecutar pruebas de regresión. La primera corrección histórica no garantiza cobertura de avisos posteriores.

### C2 · Contraseñas en los registros

`app/api/auth/login/route.ts:12-29` registra la contraseña como campo y dentro del mensaje antes de comprobar las credenciales. Afecta también a intentos fallidos que superan la validación del formulario. `lib/logger.ts:3-14` dirige los eventos a un archivo sin configurar censura de campos.

**Corrección y cierre.** Eliminar ambos usos y limitar los eventos a identificador de solicitud, resultado y datos mínimos de auditoría. Añadir censura defensiva en Pino. Comprobar con datos sintéticos que ningún destino contiene la contraseña en accesos correctos o fallidos. Censurar solo el campo estructurado dejaría intacto el mensaje.

### C3 · Recuperación de cuenta sin aleatoriedad criptográfica

`app/api/auth/forgot-password/route.ts:13-43` genera un valor determinista y lo almacena íntegro. `app/api/auth/reset-password/route.ts:13-56` comprueba uso y caducidad, pero separa el cambio de contraseña del marcado de uso. La recuperación puede comprometer la titularidad de la cuenta.

**Corrección y cierre.** Generar 32 bytes aleatorios con un generador criptográfico, enviar el enlace por un canal verificado y guardar solo su resumen. Consumirlo mediante actualización condicional y cambiar la contraseña dentro de la misma transacción. Invalidar sesiones anteriores. Verificar que se rechazan enlaces caducados y que dos solicitudes simultáneas solo permiten un cambio.

### C4 · Clave de sesión fija por defecto

`lib/server-auth.ts:12-49,113-119` firma sesiones con una clave fija si falta la configuración. Los permisos administrativos dependen del rol firmado. La configuración de Compose suministrada y los nombres de variables de `.env.local` no incluyen JWT_SECRET. Se desconoce si un despliegue externo la inyecta.

**Corrección y cierre.** Exigir una clave aleatoria de al menos 256 bits para HS256, distinta por entorno y gestionada fuera de la imagen. Comprobar que el servicio falla al arrancar sin clave y que tras la rotación se rechazan las sesiones anteriores.

## Hallazgos altos

### A1 · Cuenta administrativa de demostración en producción

`Dockerfile:26-34`, `docker-entrypoint.sh:6-10` y `prisma/seed.ts:706-716` muestran que la inicialización de una base nueva crea un administrador con contraseña fija. Volver a ejecutar la carga de datos también actualiza su contraseña.

**Corrección y cierre.** Separar migraciones y datos de demostración. Provisionar al primer administrador mediante invitación individual de un solo uso. Comprobar un arranque con volumen vacío y revisar las cuentas existentes en volúmenes persistentes.

### A2 · Almacenamiento de contraseñas con MD5 sin sal

`lib/server-auth.ts:14-16` y los archivos `route.ts` de `app/api/auth/signup:46`, `login:27` y `reset-password:46` usan un resumen rápido sin sal individual. Una copia de la base expondría a los usuarios a recuperación de contraseñas.

**Corrección y cierre.** Usar Argon2id con sal individual y parámetros calibrados. Migrar al iniciar sesión y exigir restablecimiento para cuentas expuestas o inactivas. Verificar que dos cuentas con la misma contraseña sintética tienen representaciones distintas y que ningún flujo escribe MD5.

### A3 · Autorización incompleta en la página de diagnóstico

`middleware.ts:3-39` interpreta el rol sin verificar la firma. `app/monitoring/internal-status/page.tsx:20-34` prepara datos internos del proceso sin una segunda comprobación visible. El alcance comprobado es esta página. El verificador de `lib/server-auth.ts` sí comprueba la firma.

**Corrección y cierre.** Centralizar la verificación con una biblioteca mantenida, exigir caducidad y comprobar el permiso en el servidor antes de leer diagnósticos. Cubrir en pruebas sesiones ausentes, inválidas, caducadas, ordinarias y administrativas. Solo la última debe recibir los datos.

### A4 · El navegador determina el importe del pedido

`app/checkout/CheckoutClient.tsx:128-141` envía el total. `app/api/orders/route.ts:39-153` lo conserva en el pedido pendiente aunque consulta los artículos por separado. Esto afecta a la integridad del pedido. No se verificó un cobro incorrecto.

**Corrección y cierre.** Calcular el importe en el servidor con precios vigentes, cantidades y descuentos autorizados, en unidades monetarias menores. Confirmar el pago con el proveedor antes de darlo por abonado. Probar que una discrepancia con el total del cliente provoca rechazo o recálculo y que las líneas cuadran con el total guardado.

### A5 · Configuración sensible incluida en la imagen

`.dockerignore` excluye `.env` y deja dentro `.env.local`, presente en esta copia. `Dockerfile:10-20` copia el contexto antes de compilar. Además, `app/checkout/CheckoutClient.tsx:119-140` utiliza una variable pública denominada NEXT_PUBLIC_PAYMENT_SECRET. Cualquier valor incorporado al cliente es público. No se confirmó que un proveedor acepte ese valor como credencial.

**Corrección y cierre.** Excluir `.env*` de Docker y Git, salvo plantillas saneadas. Inyectar secretos solo en el servidor en ejecución. Retirar la dependencia de un secreto en el navegador. Verificar con un marcador sintético que las capas y los recursos públicos no lo contienen. Rotar cualquier valor real distribuido.

## Hallazgos medios

### M1 · Privilegios y herramientas de la imagen

`Dockerfile:1-34` mantiene compiladores y dependencias de desarrollo en la imagen y no selecciona un usuario sin privilegios. Compose tampoco lo configura. Esto amplía el impacto de un incidente.

**Corrección y cierre.** Usar una versión LTS con soporte, separar compilación y ejecución, y asignar permisos de escritura solo a directorios necesarios. Verificar que el proceso usa un UID distinto de cero y funcionan la base, los documentos y los registros.

### M2 · Puerto publicado sin limitar la interfaz

`docker-compose.yml:4-5` publica el puerto 3000 sin restringir la interfaz. El acceso efectivo depende del cortafuegos y de la red del anfitrión.

**Corrección y cierre.** En laboratorio, limitar la publicación a la interfaz local. En producción, usar una red privada con entrada HTTPS gestionada. Confirmar en la configuración efectiva que el servicio no queda directamente expuesto.

## Alcance, evidencia y límites

- Se inventariaron 52 archivos de rutas API y 799 entradas de paquetes sin contar la raíz. Se revisó una selección de controles de autenticación, recuperación, diagnóstico, pedidos, registros, dependencias y despliegue. El inventario no equivale a cobertura de todas las rutas.
- Se contrastó el aviso oficial de Next.js. No se realizó un análisis completo de avisos transitivos. La huella SHA-256 de `package-lock.json` es `637536721772c1dcdd7b0f3ece8f4bd6b9c6182a24d147a9a8c388ea5d847f80`.
- Controles que conviene conservar incluyen las cookies HttpOnly, SameSite=Lax y Secure en producción de `lib/server-auth.ts:71-89`, y la validación de esquemas previa al procesamiento del inicio de sesión.
- No se ejecutó la aplicación ni se probaron sistemas externos, credenciales o pagos. Quedan pendientes las pruebas de cierre descritas, la revisión de permisos por propietario en las demás rutas y la validación del entorno desplegado. No se modificó el código ni se reprodujeron valores de secretos.
