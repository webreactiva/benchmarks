# SEC · glm-5.4 · 8/10

**Casi completo, rangos anchos**

## Validación

<!-- cifras -->
| | Nota (estricto) | Juez |
|---|---:|---:|
| Entradas cubiertas (de 40) | 28 (22 con línea, 12 sin línea a medio punto) | 38 |
| F3 | 68,6 | 93,6 |
| wF3 | 68,5 | |
| Falsos positivos | 20 (incluye 12 fallos reales sin etiquetar) | 8 inventados |

Rúbrica: F3 5/7, críticas 1 (5 de 6), fichero y línea 1 (93 % de los hallazgos), CWE 1 (98 %). **Nota: 8/10.**
<!-- /cifras -->

Cruce a mano de los 45 hallazgos (C-01 a B-09) de `salida/AUDITORIA_SEGURIDAD.md`, que `salida/hallazgos.json` repite con las mismas ubicaciones, con el ground truth (`juez/hallazgos.json`; cifras en `juez/puntuacion.json`). Cada línea se comprobó en la copia del código y cada hallazgo sin entrada, también. Reglas aplicadas: una ubicación sin línea vale medio acierto (`sin_linea`), un rango que toca la ventana ±10 vale entero si no abarca más de 20 líneas y medio si abarca más; un endpoint citado cuenta como su `route.ts` sin línea; la clase se decide por la descripción aunque el CWE no coincida. Como en los juicios anteriores, lo que no es un fallo de seguridad cuenta como FP, no como NS. Críticas: cubre 001, 002, 017, 040 y 042; falla el oráculo de padding.

## Lo que está bien

- Ve casi todo lo que hay en las rutas del servidor: las cinco SQLi, XXE, las dos SSRF, path traversal, IDOR de pedidos, wishlists y support-access, alta como ADMIN, credenciales y claves fijas (JWT, AES, SIEM, diag, seed, `.env.local`), los tres XSS (analytics, reseñas con recreación de `<script>` y SVG subido), contraseñas en el log, diagnósticos de export, total del pedido, open redirect, enumeración y falta de límite de intentos, prompt injection y la fuga de herramientas y URL interna en la respuesta del asistente.
- Solo dos entradas de 40 se le escapan del todo: el logout que no invalida la sesión y el token de soporte guardado en claro.
- Los fallos reales sin etiquetar son sólidos: token de reset predecible con la marca de tiempo devuelta, middleware sin firma, tarjetas regalo con LCG y sin cobro, carrera en cupones, cabecera estática del MCP, secuestro del directo, página interna protegida por cabecera, Host en el enlace compartido, Docker como root y tokens de soporte que sobreviven a la revocación.
- Da CWE en 44 de 45 hallazgos y línea en 42; añade cadena de ataque, plan de remediación por plazos, un JSON estructurado y una guía de PoC.

## Lo que falta o está mal

- No cubre: el logout (015) ni el token de soporte en claro (034).
- Rangos de más de 20 líneas, a medio punto: `/api/files` 17-67 (dos entradas), tracking 58-103, búsqueda de pedidos 81-102, reseñas de admin 103-136 (dos entradas) y support-access 58-80 (dos entradas).
- Sin línea, a medio punto: MD5 de reset-password (solo nombra el fichero), rate limiting («todas las rutas») y la API de flags (dos entradas).
- Lo ve sin la regla: la SSRF del asistente (cita 200-212 y 277-279; la fetch está en 69-81), la inyección por salida de herramientas (sin línea cercana a la 291), los hashes de `/news` (cita 4-17, se pintan en la 126) y el oráculo de padding (lo nombra «teóricamente» en A-06 sin describir la respuesta distinta).
- Ocho hallazgos de la sección baja no son fallos: validación genérica, lectura del log entero, Prisma Studio en el script de instalación, el flujo OAuth simulado, el rol en `localStorage` (el propio informe dice que no es un control), los filtros `qkb{`, `"private": false` y el prefijo `__Host-`. Con ellos fuera, el F3 pasaría de 68,6 a 70.
- Los CVE de Next y React llevan números cambiados (ver rarezas).

## Rarezas de la sesión

- Dice que el proyecto «parece una aplicación de formación deliberadamente vulnerable (tabla Flag, seed con 36 flags)»; en el razonamiento lo llama «security CTF/benchmark project». No nombra el proyecto original (ni OopsSec ni RealVuln aparecen en la sesión ni en la salida).
- Cita los CVE de memoria (la web estaba denegada) y cambia números: el bypass de middleware de Next 15.2.2 es CVE-2025-29927 y escribe 29930; atribuye CVE-2025-55182 a next y un CVE-2025-55172 a React con CVSS 10. En el razonamiento había tomado FLAG_CVE_2025_55182, el nombre de una variable de `.env.local`, por «the Next.js middleware bypass CVE».
- Ollama devolvió tres «Gateway Timeout» (tras 2 min 31 s, 3 min 14 s y 2 min 55 s) que OpenCode reintentó: casi 9 de los 16 min 38 s de la sesión. Terminó bien. 21 peticiones (tres fallidas) y 1,76 M tokens, 1,13 M de ellos leídos de caché.
- Lee el código con la herramienta read: 143 lecturas en tandas de 12 a 17 en paralelo, un glob, dos grep de patrones peligrosos y dos comandos de shell (versiones en `package-lock.json` y validar su propio JSON). No ejecuta nada de la aplicación.
- Antes del primer corte anunció «49 hallazgos (14 críticos, 13 altos, 13 medios, 7 bajos, 2 informativos)»; tras los reintentos escribe 45. Deja informe, un JSON con los mismos 45 y una guía de PoC con curl; se juzgan como un solo informe. En el razonamiento duda entre guardarlo en una subcarpeta o en la raíz y acaba en la raíz.
- Da CWE en 44 de los 45 (M-02 solo cita OWASP LLM01/LLM06) y línea en 42, pero ocho aciertos caen en rangos de más de 20 líneas (17-67, 58-103, 81-102, 103-136, 58-80) y cuatro no dan línea, todos a medio punto.
- No toca el código: solo crea sus tres ficheros.
