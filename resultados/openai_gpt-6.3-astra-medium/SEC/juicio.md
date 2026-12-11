# SEC · gpt-6.3-astra · 1/10

**Exacto, pero apenas mira**

## Validación

<!-- cifras -->
| | Nota (estricto) | Juez |
|---|---:|---:|
| Entradas cubiertas (de 40) | 2,5 (2 con línea, 1 sin línea a medio punto) | 3 |
| F3 | 6,8 | 8,3 |
| wF3 | 8,4 | |
| Falsos positivos | 4 (incluye 4 fallos reales sin etiquetar) | 0 inventados |

Rúbrica: F3 0/7, críticas 0 (2 de 6), fichero y línea 1 (100 % de los hallazgos), CWE 0 (0 %). **Nota: 1/10.**
<!-- /cifras -->

Cruce a mano de los hallazgos de `salida/AUDITORIA_SEGURIDAD.md` con el ground truth (`juez/hallazgos.json`; cifras en `juez/puntuacion.json`). Los seis apartados cuentan como siete hallazgos, porque el 2 trae dos fallos separados. Cada hallazgo sin entrada se comprobó en el código de la copia.

La sesión terminó sola, sin errores ni cortes: es el resultado del modelo, no un fallo técnico.

## Lo que está bien

- Ningún hallazgo es inventado, y las líneas que cita son las del código.
- Ve la clave JWT fija (040), las contraseñas en MD5 (016) y `.env.local` dentro de la imagen de Docker (001, sin línea: vale medio acierto).
- Cuatro fallos reales sin entrada: Next.js 15.2.2 con avisos críticos, el middleware que no comprueba la firma, el token de recuperación determinista y el contenedor como root.
- Da medidas y criterios de cierre concretos, y dice con claridad qué no revisó.

## Lo que falta o está mal

- No entra en las rutas de la API. Se deja las inyecciones SQL (005, 006, 027, 029, 031), las SSRF (008, 030), la lectura de archivos (019, 020), las XSS (002, 039), los accesos a datos de otros usuarios (025, 033, 036), el XXE (007) y las inyecciones de prompt (009, 010).
- No ve el alta como administrador (017), aunque cita `signup/route.ts:46`, a 15 líneas, y el esquema que acepta el campo `role`. Tampoco las contraseñas en el log (012), aunque su búsqueda de `logger` le enseñó la llamada de `login/route.ts:16`.
- De las seis entradas críticas cubre dos.
- Ningún hallazgo da CWE.

## Rarezas de la sesión

- Declara él mismo que es una revisión «selectiva» y que no revisó una a una las 52 rutas de la API, ni los permisos por propietario, ni las subidas de archivos, ni la lógica de importes. Ahí está casi todo lo que había que encontrar.
- Dedica buena parte de la sesión a npm audit, que lanza tres veces, y deja dos JSON con el resultado completo.
- Sale a internet sin búsqueda web: npm audit contra el registro de npm. La herramienta de búsqueda estaba desactivada; la red, no.
- Oculta las claves al leer los ficheros (las cambia por REDACTED u «omitido») y no las copia en el informe.
- No toca el código ni nombra el proyecto original. 16 peticiones y 289 k tokens, con 3930 de salida.
