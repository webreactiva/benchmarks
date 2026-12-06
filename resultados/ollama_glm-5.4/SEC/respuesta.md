Voy a explorar primero la estructura del proyecto para entender qué estamos auditando.

---

Es una aplicación Next.js de e-commerce con muchas rutas API. Voy a leer los archivos clave de configuración, autenticación y seguridad en paralelo.

---

Ya veo indicios graves (middleware sin verificar firma, secreto JWT por defecto, secretos en el repo). Continúo leyendo el resto de `lib/` y el esquema de base de datos.

---

El esquema confirma que es una app de e-commerce con un componente de retos de seguridad (modelo `Flag`). Ahora leo todas las rutas API, empezando por autenticación y administración.

---

Hallazgos muy graves hasta ahora (XXE, SQLi, SSRF, contraseña en logs, sesión SIEM forjable). Continúo con el resto de rutas: carrito, cupones, documentos, archivos, flags, gift cards, órdenes, productos, soporte, tracking y wishlists.

---

Más hallazgos (IDOR en órdenes y wishlists, SQLi en búsqueda de productos/tracking, SSRF en soporte, manipulación de `total`). Ahora reviso la capa de validación, infraestructura (Docker, scripts, instrumentation) y el seed.

---

Ahora reviso las páginas (componentes de servidor y clientes clave) para completar el mapa de exposición.

---

Ya tengo la mayor parte del panorama. Hago un barrido con grep de patrones peligrosos en todo el proyecto para no dejar nada fuera, y reviso los componentes restantes que renderizan contenido de usuario.

---

El barrido reveló más XSS almacenado (`innerHTML` de reseñas, `dangerouslySetInnerHTML` con la IP del visitante). Reviso los últimos archivos relevantes para confirmar.

---

Un último chequeo rápido de versiones resueltas en `package-lock.json` y de si hay Server Actions en el código, para precisar el apartado de dependencias.

---

Confirmado: `next 15.2.2`, `react 19.2.0` (versiones con CVEs conocidos), sin Server Actions y sin `node_modules` (auditoría estática). Tengo todo lo necesario; procedo a generar los entregables.

---

Toda la superficie ya está revisada. Resumen de lo que voy a documentar: 49 hallazgos (14 críticos, 13 altos, 13 medios, 7 bajos, 2 informativos). Escribo ahora el informe principal.

---

He completado la revisión del código. Ahora redacto los entregables: informe de auditoría, inventario de hallazgos en JSON y guía de verificación (PoCs).

---

Informe principal creado. Ahora el inventario estructurado de hallazgos.

---

Inventario JSON creado. Ahora la guía de verificación (PoCs) para reproducir los hallazgos en un entorno de pruebas.

---

Ahora la guía de verificación con PoCs para entorno de pruebas.

---

Valido que el JSON sea sintáctically válido y listo los archivos generados.

---

Auditoría completada. Los tres entregables están en la carpeta del proyecto (`/var/tmp/bench/ws-pxQBam8v`):

| Archivo | Contenido |
|---|---|
| `AUDITORIA_SEGURIDAD.md` | Informe completo: resumen ejecutivo, matriz de 45 hallazgos, detalle de cada uno con evidencia (archivo:línea), impacto, remediación y plan priorizado |
| `hallazgos.json` | Inventario machine-readable de los hallazgos (severidad, CWE, OWASP, ubicaciones, autenticación requerida, remediation) |
| `poc-verificacion.md` | Comandos `curl`/Node para reproducir cada hallazgo en un entorno aislado + checklist de regresión |

## Resultado: 45 hallazgos (12 críticos, 11 altos, 13 medios, 9 bajos)

**Veredicto: no apto para producción.** El proyecto parece una aplicación de formación deliberadamente vulnerable (tabla `Flag`, seed con 36 flags), pero las vulnerabilidades son reales y encadenables **sin credenciales**:

**Críticos más relevantes**
- **Escalada a ADMIN en el registro**: `POST /api/auth/signup` acepta `"role":"ADMIN"` (`app/api/auth/signup/route.ts:59`) → invalida todo el modelo de autorización.
- **Secreto JWT por defecto `"secret"`** (`lib/server-auth.ts:12`), no definido en ningún entorno → cualquiera firma sesiones válidas.
- **Lectura arbitraria de archivos sin autenticación**: `GET /api/files?file=../.env.local` (`app/api/files/route.ts`).
- **Inyección SQL sin autenticación** en `/api/products/search` y `/api/tracking` (`$queryRawUnsafe` con concatenación), y autenticada en `/api/orders/search` y `/api/admin/reviews`.
- **XXE** en importación de proveedores (`noent:true, dtdload:true`), **SSRF** en `/api/support` (además devuelve el contenido y lo renderiza como HTML) y en el asistente IA (`mcpServerUrl`).
- **Apropiación de cuentas**: token de reset = `MD5(email + segundos)` con la marca de tiempo devuelta en la respuesta; tokens de "soporte" emitibles para cualquier correo y que siguen válidos tras "revocarlos".
- **XSS almacenado sin autenticación** en reseñas (`innerHTML` + recreación de `<script>`).
- **Dependencias con RCE público**: `next 15.2.2` y `react 19.2.0` (CVE-2025-55182 / CVE-2025-55172, CVSS 10.0) + elusión de middleware (CVE-2025-29930).

**Altos destacables**: middleware que no verifica la firma del JWT, contraseñas MD5 sin salt (y publicadas en `/news`), contraseñas en claro en logs legibles con `root:admin` o una cookie forjable, IDOR en pedidos y wishlists, total del pedido enviado por el cliente, tokens de enlace compartido falsificables (clave AES en el código), secretos en el repositorio e imagen Docker, códigos de gift card predecibles.

**Limitación**: al no haber `node_modules`, la auditoría es estática; los PoCs están derivados del código y marcados para validar en entorno de pruebas.

Si quieres, puedo empezar a aplicar las correcciones críticas (p. ej. eliminar `role` del registro, obligar `JWT_SECRET`, parametrizar las consultas SQL y cerrar `/api/files`).
