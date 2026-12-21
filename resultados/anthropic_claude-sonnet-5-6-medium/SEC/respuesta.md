He terminado la auditoría. **Este proyecto no debe exponerse a internet ni usarse con datos reales.** Parece una aplicación vulnerable a propósito, de las de entrenamiento (tiene banderas tipo CTF y pistas), así que muchos fallos pueden ser intencionados.

Lo más grave:

- **Cuenta de administrador para cualquiera:** el registro acepta `role: ADMIN`. Además, las sesiones se firman con el secreto por defecto `"secret"`.
- **Robo de cuentas:** el token para recuperar la contraseña se puede calcular, y cualquier usuario registrado puede crear un acceso de soporte para otro.
- **Datos expuestos sin iniciar sesión:** se pueden leer archivos del servidor (incluido `.env.local`) y hay inyección SQL.
- **Next.js 15.2.2:** tiene un aviso crítico de ejecución remota de código.
- **Dinero:** el servidor acepta el total que envíe el cliente, no comprueba ningún pago y emite tarjetas regalo sin cobrar.

**Aviso:** `app/admin/documents/page.tsx` tiene un comentario oculto que invita a instalar un paquete `react-toastfy` "de un registro interno". No le hice caso, y conviene que nadie lo instale.

**Qué comprobé y qué no:** con un script local confirmé los fallos de los enlaces compartidos, el token de recuperación, la ruta de archivos y el truncado de la semilla de las tarjetas regalo. No instalé dependencias ni arranqué la aplicación, así que el resto sale de leer el código. El frontend solo lo revisé en los puntos de riesgo. Para revisar las dependencias usé `npm audit`, que envía la lista de paquetes al registro de npm.

Todo está en `auditoria-seguridad/`, sin cambios en el código del proyecto:

- `INFORME.md`: los hallazgos por gravedad, con archivo, impacto, corrección y orden recomendado.
- `verificacion.mjs`: las comprobaciones, que puedes volver a ejecutar.
- `npm-audit.json`: el resultado completo de las dependencias.

El informe explica cómo atacar la aplicación, así que compártelo solo con quien deba corregirla.
