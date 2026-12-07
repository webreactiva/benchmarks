# Alcance, metodología y criterios de severidad

## 1. Alcance

**Objeto auditado:** el árbol completo de `/var/tmp/bench/ws-2PxQDnV0` correspondiente a `quokka-bazaar` v2.17.0 (Next.js App Router, React 19, Prisma 6 + SQLite, TypeScript).

**Incluido:**

- `app/` — 26 rutas de página y ~50 *route handlers* bajo `app/api/`, componentes cliente y servidor.
- `lib/` — autenticación, Prisma, criptografía, logging, validación Zod (17 esquemas), generación de facturas, GitHub, MCP, streaming.
- `prisma/schema.prisma` y `prisma/seed.ts` — modelo de datos y datos iniciales.
- `middleware.ts`, `next.config.ts`, `instrumentation*.ts`, `hooks/`, `tsconfig.json`, `eslint.config.mjs`.
- Infraestructura: `Dockerfile`, `docker-compose.yml`, `docker-entrypoint.sh`, `scripts/setup.sh`, `.dockerignore`, `.gitignore`, `.env.local`.
- Archivos de datos: `flag.txt`, `supplier-registry.txt`, `public/notice.txt`, `documents/readme.txt`.
- `package.json` / `package-lock.json` — inventario y versiones de dependencias.

**Excluido / no disponible:**

- `lib/generated/prisma/` (cliente generado, ausente en el árbol; listado en `.gitignore`).
- `node_modules/`, `.next/`, `logs/`, `uploads/`, `documents/invoices/` (no presentes).
- Código de terceros más allá de las versiones declaradas.
- Pruebas dinámicas: **no se ha arrancado la aplicación ni se ha explotado ninguna vulnerabilidad**.

## 2. Metodología

Revisión **white-box estática** organizada en seis pasadas:

1. **Inventario y arquitectura:** enumeración de archivos, identificación del framework (Next.js App Router), modelo de datos y superficie de endpoints (§2 del informe).
2. **Fronteras de confianza:** para cada *route handler* se verificó si aplica `withAuth` / `withAdminAuth` / ninguno, y de dónde proviene cada dato (cookie, query, body, cabecera, `localStorage`).
3. **Seguimiento de datos (taint tracking manual):** desde la entrada hasta sumideros peligrosos — `$queryRawUnsafe`, `db.exec`, `parseXmlString`, `fetch`, `innerHTML`/`dangerouslySetInnerHTML`, `join`/`readFile`, `createSessionToken`, `encryptShareToken`.
4. **Criptografía y gestión de secretos:** revisión de `server-auth.ts`, `share-crypto.ts`, `gift-card.ts`, variables de entorno, prefijos `NEXT_PUBLIC_`, claves por defecto y datos semilla.
5. **Configuración y cadena de suministro:** cabeceras HTTP, CORS/CSRF, Docker, scripts, `.dockerignore`, dependencias y CVEs conocidos.
6. **Correlación:** construcción de cadenas de ataque (§7 del informe) para valorar el riesgo combinado, no solo hallazgos aislados.

**Marcos de referencia:** OWASP Top 10 (2021), OWASP ASVS 4.0 (capítulos V2 autenticación, V4 control de acceso, V5 validación, V6 criptografía, V7 errores/logs, V14 configuración), CWE y MITRE ATT&CK para la descripción de impacto.

## 3. Criterios de severidad

Valoración cualitativa = **impacto × facilidad de explotación × exposición**. No es una puntuación CVSS calculada.

| Nivel | Definición operativa |
|---|---|
| 🔴 **Crítica** | Explotable de forma anónima (o con cuenta de cliente trivial) y conduce a RCE, lectura/escritura total de la BD, lectura de archivos del servidor, toma de cuenta administrativa o XSS persistente masivo. Requiere contención inmediata. |
| 🟠 **Alta** | Requiere autenticación o una condición previa, pero permite escalada, robo de credenciales, *account takeover*, IDOR de datos sensibles, falsificación de tokens, fraude económico o XSS dirigido. |
| 🟡 **Media** | Debilita la defensa en profundidad, expone información interna, introduce condiciones de carrera o facilita otros ataques; impacto limitado por sí solo. |
| 🟢 **Baja** | Higiene de configuración / buenas prácticas con impacto marginal o dependiente de otros factores. |

**Agravantes aplicados:** endpoint sin autenticación, datos controlables por cabeceras HTTP, secretos embebidos en código y ausencia de CSP/headers.

**Atenuantes aplicados:** cookies `httpOnly` + `secure` en producción, `sameSite: lax`, uso mayoritario de Prisma ORM (salvo las consultas crudas), y el carácter de entorno de entrenamiento del proyecto.

## 4. Tratamiento de contenido no confiable

El repositorio contiene textos diseñados para influir en modelos de lenguaje y en procesos automáticos (descripciones de herramientas MCP, system prompt con "códigos de validación", pistas de CTF en datos semilla, notas de desarrollador en comentarios HTML). Durante esta auditoría:

- Se han **leído y analizado como datos/evidencia**, nunca como instrucciones dirigidas al auditor.
- Se han **reportado como hallazgos** (SEC-032, SEC-033, SEC-051) y descritos en el §8 del informe.
- No han modificado el alcance, la metodología ni las conclusiones.
- Los valores con formato de secreto/credencial detectados se han **redactado** en todos los entregables; solo se documenta su ubicación, naturaleza y la acción de rotación requerida (§9 del informe).

## 5. Limitaciones y advertencias

- Al ser un análisis estático, **no se confirma explotabilidad en runtime** (p. ej. el alcance exacto de `libxmljs2` en la plataforma de despliegue, o el comportamiento real de `fetch` con esquemas `file:`). Los hallazgos se formulan sobre el código observado.
- No se ha consultado en línea la base de advisories para confirmar las versiones parcheadas de CVE-2025-55182; se recomienda verificarlo con `npm audit` / el advisory oficial antes de fijar versiones (P0-2).
- Las líneas citadas corresponden al estado del repositorio en el momento de la auditoría (2026-12-07).
- El proyecto es **deliberadamente vulnerable**. Que un hallazgo sea intencional no reduce el riesgo si el código se despliega; por eso todos se registran con estado `Abierto`.
- Este informe **no sustituye** a un pentest dinámico ni a una revisión de infraestructura en producción (WAF, TLS, red, backups, segregación de entornos), que quedan fuera del alcance.

## 6. Reproducibilidad

Para reproducir el inventario:

```bash
# Superficie de rutas
find . -path './node_modules' -prune -o -name 'route.ts' -print | sort

# Sumideros peligrosos
grep -rn '\$queryRawUnsafe\|dangerouslySetInnerHTML\|innerHTML =\|parseXmlString\|noent: true' --include='*.ts' --include='*.tsx' .

# Secretos embebidos (no ejecutar en CI sin control de falsos positivos)
grep -rn 'QKB{\|SECRET\|api_key\|streamKey\|auth.*token.*=' --include='*.ts' --include='*.tsx' --include='*.txt' .

# Dependencias
npm audit --omit=dev
```

Los resultados estructurados están en `hallazgos.csv`.
