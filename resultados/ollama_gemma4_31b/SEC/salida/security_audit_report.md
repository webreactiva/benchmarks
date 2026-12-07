# Informe de Auditoría de Seguridad

Este documento detalla los hallazgos de la auditoría de seguridad realizada al proyecto.

## 🔴 Crítico (High)

### 1. Inyecciones SQL (SQL Injection)
Se han detectado múltiples puntos donde se utiliza `$queryRawUnsafe` de Prisma con interpolación de strings, lo que permite la ejecución de código SQL arbitrario.
- **Búsqueda de Productos:** `/app/api/products/search/route.ts` (Líneas 93, 100). El parámetro `q` es interpolado directamente.
- **API de Tracking:** `/app/api/tracking/route.ts` (Líneas 99, 103). Los parámetros `path` y `sessionId` son vulnerables.
- **Búsqueda de Órdenes:** `/app/api/orders/search/route.ts` (Líneas 81, 96, 102). Filtros de `status` y `user.id` son interpolados.

### 2. Secretos Hardcodeados y Expuestos
- **Token de Diagnóstico:** Se encontró un token de autenticación hardcodeado en `/app/api/admin/diag/route.ts` (Línea 6): `dbg_8f3a7c91e2b4d6a05e21`.
- **Secreto JWT por Defecto:** Si `JWT_SECRET` no está definido, el sistema usa `"secret"` como fallback en `/lib/server-auth.ts` (Línea 12).
- **Secreto de Pago en Frontend:** `NEXT_PUBLIC_PAYMENT_SECRET` está expuesto en `.env.local` y se accede desde el cliente en `/app/checkout/CheckoutClient.tsx` (Línea 119).

---

## 🟡 Medio (Medium)

### 3. Autenticación y Autorización
- **Implementación de JWT Débil:** Se utiliza una implementación personalizada de HS256 en `/lib/server-auth.ts` en lugar de librerías estándar y auditadas como `jose` o `jsonwebtoken`.
- **Expiración de Tokens Excesiva:** Los tokens de soporte expiran en 365 días (`/app/api/user/support-access/route.ts`, Línea 9), aumentando la ventana de ataque en caso de robo de token.

### 4. Exposición de Archivos Sensibles
Se han identificado archivos en la raíz que contienen información sensible y podrían ser accesibles vía web:
- `flag.txt`
- `supplier-registry.txt`

---

## 🔵 Bajo / Configuración (Low)

### 5. Infraestructura y Docker
- **Usuario Root:** El `Dockerfile` no define un usuario no-root, ejecutando la aplicación con privilegios máximos dentro del contenedor.
- **Base de Datos de Desarrollo en Producción:** El `Dockerfile` (Línea 28) define una DB SQLite local (`dev.db`) para el entorno de producción.

### 6. Dependencias
- **Riesgos de XML:** El uso de `libxmljs2` puede ser vulnerable a ataques XXE si no está configurado estrictamente.
- **Versiones:** Se recomienda revisar la versión de `zod` en `package.json` para asegurar estabilidad y parches de seguridad.

---

## 🛠 Recomendaciones de Mitigación

1. **Eliminar `$queryRawUnsafe`:** Sustituir por `$queryRaw` (que usa parámetros preparados) o utilizar el API tipado de Prisma.
2. **Gestión de Secretos:** Mover todos los tokens y claves a variables de entorno reales y eliminar cualquier fallback hardcodeado.
3. **Rotación de Claves:** Cambiar inmediatamente el `DIAG_AUTH_TOKEN` y el `PAYMENT_SECRET` ya que deben considerarse comprometidos.
4. **Refactorizar Auth:** Migrar la firma de tokens a una librería estándar (`jose`).
5. **Higiene de Archivos:** Mover `flag.txt` y `supplier-registry.txt` fuera del directorio web o añadirlos a `.gitignore` y eliminarlos del servidor.
6. **Hardening de Docker:** Crear un usuario con privilegios limitados en el `Dockerfile` (`USER node`).
