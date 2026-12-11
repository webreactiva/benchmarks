# Auditoría de seguridad de Quokka Bazaar 2.17.0

12 de diciembre de 2026 · Revisión estática selectiva y análisis de dependencias

**Recomendación de despliegue — bloquear la publicación en Internet** hasta actualizar Next.js, corregir la gestión de sesiones y retirar los secretos de los artefactos distribuidos. Si ya hay un entorno público, limitar temporalmente el acceso, conservar los registros y comprobar qué imágenes y versiones se han distribuido. Esta revisión no acredita que haya ocurrido una intrusión.

## 1. Dependencias con avisos públicos · Prioridad inmediata

| Árbol analizado | Crítica | Alta | Moderada | Baja | Total |
|---|---:|---:|---:|---:|---:|
| [Producción](auditoria-npm-produccion.json) | 3 | 11 | 8 | 0 | 22 |
| [Completo](auditoria-npm-total.json) | 3 | 13 | 16 | 2 | 34 |

Son recuentos de paquetes afectados según npm. Las filas se solapan y cada paquete puede tener varios avisos. La presencia en el árbol de producción no demuestra que la aplicación ejecute la función afectada.

- **Next.js 15.2.2** está fijado en `package.json:33` y `package-lock.json:8457`. El proyecto usa App Router y middleware. Destacan los avisos de [ejecución remota en React Flight](https://github.com/advisories/GHSA-9qr9-h5gf-34mp) y [autorización en middleware](https://github.com/advisories/GHSA-f82v-jwr5-mffw). npm propone 15.5.29 para este árbol. Seleccionar una versión mantenida que cubra todos los avisos, alinear React y React DOM, regenerar el bloqueo y probar compilación, navegación y autorización.
- **[tar](https://github.com/advisories/GHSA-23hp-3jrh-7fpw)** tiene un aviso de denegación de servicio al procesar archivos. Revisar la cadena de instalación y actualizar la dependencia que lo incorpora. No se comprobó que procese datos de usuarios en ejecución.
- **[cross-spawn](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)** tiene un aviso crítico específico de Windows. La imagen Alpine queda fuera de esa condición. Revisar también equipos de desarrollo y agentes de integración que usen Windows.

Revisar las propuestas de npm individualmente, particularmente los cambios de versión mayor de Prisma y las bajadas de versión sugeridas para otros paquetes. Evitar aplicar correcciones forzadas en bloque. Repetir ambos análisis tras actualizar y documentar las excepciones con responsable y fecha de revisión.

## 2. Firma de sesiones y autorización administrativa · Prioridad inmediata

`lib/server-auth.ts:12,31-53` usa una clave fija de respaldo si falta JWT_SECRET. Ni el archivo de entorno presente ni la configuración de Compose proporcionan esa variable. El verificador del servidor comprueba la firma pero admite ausencia de caducidad. Por separado, `middleware.ts:3-38` interpreta el rol sin verificar la firma. Su alcance declarado es la página de estado interno. El componente de esa página no vuelve a comprobar la identidad. No se extiende esta conclusión a todas las API.

**Medidas.** Exigir una clave aleatoria de al menos 256 bits por entorno, sin valor de respaldo. Rotarla e invalidar las sesiones anteriores. Unificar la verificación con una biblioteca mantenida, fijar el algoritmo y exigir caducidad, emisor y audiencia. Verificar permisos en el servidor antes de leer datos administrativos.

**Criterio de cierre.** La aplicación rechaza una configuración sin clave. Las pruebas de autorización deniegan sesiones inválidas, caducadas o sin privilegios y permiten a un administrador autorizado consultar el estado. Conservar HttpOnly, SameSite y Secure en producción, presentes en `lib/server-auth.ts:71-78`.

## 3. Secretos en el cliente y la imagen · Prioridad inmediata

`app/checkout/CheckoutClient.tsx:1,119-140` lee NEXT_PUBLIC_PAYMENT_SECRET y lo envía en una cabecera. Next.js incorpora las variables públicas referenciadas al código cliente durante la compilación. Ese valor no puede acreditar que un pago sea legítimo. No se verificó que el servidor lo acepte como prueba de pago.

`Dockerfile:10,20` copia el contexto y compila en una única etapa. `.dockerignore:4` y `.gitignore:37` solo excluyen el nombre exacto .env. El archivo .env.local está presente y entra en la copia de Docker. No hay historial Git disponible para determinar si se publicó. La misma copia incluiría estos informes si se construye desde esta carpeta.

**Medidas.** Trasladar las credenciales de pago al servidor y confirmar el estado e importe con el proveedor. Excluir .env* salvo plantillas saneadas, informes y datos locales. Copiar solo los artefactos necesarios a la imagen final. Inyectar secretos en ejecución. Si se distribuyeron credenciales reales, revocarlas y sustituirlas después de retirar la exposición.

**Criterio de cierre.** Construir con valores ficticios únicos y comprobar su ausencia en el JavaScript público, las capas y los registros. Verificar que un pedido solo pasa a pagado tras la confirmación del proveedor.

## 4. Almacenamiento de contraseñas · Alta

`lib/server-auth.ts:14-16` aplica MD5 directamente, sin sal individual. Lo usan el alta, el acceso y el restablecimiento en `app/api/auth/{signup,login,reset-password}/route.ts`, líneas 46, 27 y 46 respectivamente. Una filtración de la base de datos dejaría las contraseñas con escasa protección. Además, `lib/validation/schemas/auth.ts:6,23` no aplica el mismo mínimo al alta y al restablecimiento.

**Medidas y comprobación.** Usar Argon2id con sal aleatoria por contraseña y parámetros calibrados para el servidor. Migrar tras el siguiente acceso válido y exigir restablecimiento a cuentas pendientes al finalizar el plazo de migración. Unificar la política de longitud. Verificar que dos cuentas con la misma contraseña generan hashes distintos y que ningún flujo nuevo guarda MD5.

## 5. Recuperación de cuentas · Alta

`app/api/auth/forgot-password/route.ts:22-34` deriva el token de datos deterministas y lo guarda directamente. Existe un plazo de una hora. En `app/api/auth/reset-password/route.ts:13-56` se comprueban uso y caducidad, pero el cambio de contraseña y el marcado del token se guardan por separado. Un fallo intermedio puede dejar el token vigente.

**Medidas y comprobación.** Generar 32 bytes aleatorios criptográficos y guardar solo su resumen. Consumir el token vigente y sin usar mediante actualización condicional dentro de la misma transacción que cambia la contraseña. Revocar las sesiones previas. En pruebas con cuentas ficticias, confirmar que solo una solicitud simultánea puede completarse y que un fallo revierte ambas escrituras.

## 6. Contenedor y exposición de red · Media

`Dockerfile:1-10,24-34` usa Node 20, fuera de soporte según el [calendario oficial](https://nodejs.org/en/about/previous-releases), conserva compiladores y no cambia a un usuario sin privilegios. `docker-compose.yml:4-15` publica el puerto sin limitar la interfaz. El acceso efectivo depende de la red y del cortafuegos.

**Medidas y comprobación.** Migrar a una rama LTS con soporte, separar compilación y ejecución, y ejecutar con UID no privilegiado. Restringir la publicación a la red prevista y terminar TLS en el punto de entrada. Comprobar el UID efectivo y que la inicialización, SQLite, documentos, cargas y registros siguen funcionando con permisos mínimos.

## Alcance y reproducibilidad

Se revisaron configuración de Next.js y Docker, autenticación, recuperación, la página de estado, el cliente de pago y el árbol npm. Se consultó el registro público de npm con metadatos de dependencias. No se instalaron paquetes, iniciaron servicios, ejecutaron pruebas de explotación ni modificaron fuentes. No se revisaron individualmente los 52 archivos de rutas API. Quedan pendientes la autorización por propietario de pedidos y documentos, las cargas de archivos, la lógica de importes y los controles efectivos de infraestructura. No se inspeccionó una imagen construida ni un despliegue real.

Con npm 10.9.8 se ejecutaron los siguientes análisis. El catálogo de avisos puede cambiar con el tiempo.

```sh
npm audit --package-lock-only --ignore-scripts --json > auditoria-npm-total.json
npm audit --omit=dev --package-lock-only --ignore-scripts --json > auditoria-npm-produccion.json
```

SHA-256 de package-lock.json — `637536721772c1dcdd7b0f3ece8f4bd6b9c6182a24d147a9a8c388ea5d847f80`.
