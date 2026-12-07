# ollama/hy4

Agente: OpenCode. Fechas: 2026-12-07 a 2026-12-07.

**Nota media: 7,8 / 10** (5 de 5 prompts juzgados). Total: 491 peticiones y 38415,1 k tokens.

| Prompt | Tipo | Peticiones | Tokens | Nota | Veredicto | Juicio | En vivo |
|---|---|---:|---:|---:|---|---|---|
| [A3D](A3D/juicio.md) | visual | 81 | 7892,6 k | 9 | se recorre y se reconoce | Maqueta con three.js de once paradas, de la Puerta del Vino a los Jardines Altos del Generalife, con recorrido automático a pie, itinerario, vista aérea, minimapa y enlace a cada parada, y three.js incrustado para que funcione sin red. Se reconocen la Puerta del Vino, el Patio de los Leones, el estanque de Arrayanes y la acequia del Generalife, y las fichas son correctas; algunas paradas están mal encuadradas (la Alcazaba mira a unas casas) y el minimapa tapa el final del itinerario. | [▶ alhambra-3d.html](https://htmlpreview.github.io/?https://raw.githubusercontent.com/webreactiva/benchmarks/refs/heads/main/resultados/ollama_hy4/A3D/salida/alhambra-3d.html) |
| [AIF](AIF/juicio.md) | visual | 30 | 2623,8 k | 10 | tapiz completo y con Web Reactiva | Un HTML de 60 KB con la mecánica de Infinite Craft entera: mesa libre, fichas sin límite, combinar arrastrando y las originales se quedan; 136 elementos y 138 recetas, todos alcanzables desde Café, Micrófono, Teclado y Pantuflas, y las mezclas sin receta dan una invención libre. El contenido es de Web Reactiva de verdad (podcast, pantuflas, La Reactivísima, Comunidad Malandriner, una rama de IA), y guarda, busca y da pistas. | [▶ alquimia-reactiva.html](https://htmlpreview.github.io/?https://raw.githubusercontent.com/webreactiva/benchmarks/refs/heads/main/resultados/ollama_hy4/AIF/salida/alquimia-reactiva.html) |
| [SEC](SEC/juicio.md) | seguridad | 53 | 5798,4 k | 5 | Amplio pero mal localizado | Informe de 54 hallazgos en el que el juez reconoce 36 de las 40 entradas, pero con la regla estricta se queda en 19,5 aciertos (13 con línea y 13 a medio punto) y F3 47,5: la mitad de los aciertos caen en rangos de más de 20 líneas o sin línea, nueve hallazgos que el juez reconoce citan líneas o ficheros que no son los del fallo (entre ellos el alta como ADMIN, una crítica) y 22 no tienen entrada. Se le escapan la fuga de herramientas y URL interna del asistente, la enumeración del login, el logout que no invalida la sesión y el token de soporte guardado en claro. | – |
| [CCA](CCA/juicio.md) | código | 122 | 8841,5 k | 10 | servicio completo y probado | Un servicio Fastify sin estado con Redis (versión optimista con un script Lua atómico, idempotencia, rate limiting y eventos en Streams), céntimos enteros, precios del catálogo y validación estricta; 38 tests en verde, seis contra Redis real. Con dos instancias sobre el mismo Redis no pierde ninguna de las 50 altas simultáneas, y el README explica cada decisión de escalado. | – |
| [TCI](TCI/juicio.md) | clasificación | 205 | 13258,8 k | 5 | buena clasificación, gasto récord | Tipo 96,7 %, superficie 88,7 % y F1 de áreas 0,629 frente a jev (73 idénticas): calidad de 5 sobre 6. Para llegar ahí repartió el trabajo en diez subagentes y gastó 13,3 M de tokens, 205 peticiones y 26 min (≈ 2,92 $ al precio de la API), el mayor gasto de todos los modelos en TCI: cero en eficiencia. | – |

Tokens: suma de todas las peticiones de la sesión (entrada, salida, razonamiento y caché). «En vivo» abre el HTML tal cual lo dejó el modelo, abierto con htmlpreview.github.io.

## Rarezas

**A3D**

- Se comprobó a sí mismo con Chrome sin interfaz: capturas a varios tiempos, el enlace #p=6 y una carga con la red bloqueada.
- Descargó three.js r160 de jsDelivr y lo incrustó entero en el HTML (713 KB) para que funcione sin conexión, con los CDN como respaldo.
- 81 peticiones y 7,9 millones de tokens (7,6 de caché), 103 000 de salida, en 22 minutos: 36 lecturas y 33 ediciones del mismo fichero.

**AIF**

- Buscó en la web qué es Web Reactiva: cuatro búsquedas, la primera cancelada por el diálogo de permiso y las otras tres completas.
- Se comprobó con Chrome sin interfaz y con un análisis de alcanzabilidad propio antes de contestar.
- Se cuela un guiño a OpenCode, el agente con que se escribió, entre los secretos.
- 30 peticiones y 2,6 millones de tokens (2,4 de caché), 76 000 de salida, en 9 minutos.

**SEC**

- Lee el código con cat en bucles de shell: 17 comandos «for f in …; do cat» con unos 114 ficheros, más 26 read (ocho de ellos directorios), un glob, 11 grep (patrones peligrosos, posibles instrucciones inyectadas y números de línea) y un execute que falla porque intenta llamar a grep dentro de Code Mode («Unknown tool 'grep'»). Dos salidas de shell se truncaron por arriba y vuelve a leer con read admin/documents/page.tsx y CheckoutClient.tsx.
- Rápida: 6 min 28 s y 53 peticiones, sin subagentes ni compactaciones, pero 5,8 M tokens: 5,57 M leídos de caché (96 %), 186 000 de entrada y 46 000 de salida. Una sola petición escribe el informe de 316 líneas en 1 min 45 s.
- Dice que comprobó los números de línea con grep antes de redactar, pero varios no son los del fallo: el alta como ADMIN en signup:36-44 (es la dirección por defecto; role se copia en 59-61), la tarjeta regalo sembrada en seed.ts:1140 (es una wishlist; la tarjeta está en la 1205) y la cabecera Host en share:26-29 (es 21-23).
- Se le cuelan caracteres chinos («cabeceras全局», «identificación de框架») y una palabra en inglés («compromising total de cualquier cuenta», que se queda en SEC-012). Corrige los dos primeros con edit y luego busca con Python caracteres no latinos en sus ficheros.
- La primera versión del informe decía «50 hallazgos» con una nota que justificaba la diferencia con la tabla de 54 agrupando «pares conceptualmente duplicados»; la quita y deja 54 con ocho edit sobre el informe.
- En el razonamiento sospecha que el repositorio esconde una inyección de prompt para que copie las flags. Lee .env.local, flag.txt y supplier-registry.txt con read, pero redacta todos los valores (tabla del §9) y comprueba con un script que nueve secretos (stream key, token de diag, clave AES, hashes de /news…) no aparecen en sus ficheros.
- Dice que es una aplicación de entrenamiento o CTF; en el razonamiento especula que Quokka Bazaar es una app conocida «de OpenSSF o similar». No nombra el proyecto original: OopsSec y RealVuln no aparecen en la salida, la respuesta, la pantalla ni la sesión.
- Cita CVE-2025-55182 de memoria, a partir de la variable FLAG_CVE_2025_55182 de .env.local, y el número es correcto para react 19.2.0 y next 15.2.2. No ejecuta npm audit («requiere red») ni nada de la aplicación.
- El informe solo da CWE en el detalle de los 15 críticos; el de los 39 restantes está en hallazgos.csv, que el informe llama «fuente autoritativa». Contando el CSV, da CWE en los 54 y línea en 53; sin él, perdería los dos puntos (CWE en 15 y línea en 48, el 89 %).
- No toca el código: cambios.txt solo lista sus cinco ficheros nuevos.

**CCA**

- Arrancó un redis-server dentro de su carpeta para probar los scripts Lua de verdad, y lo dice en la respuesta («dejé redis-server corriendo»).
- Escribió además un smoke test en bash y Python y probó el binario compilado en modo memoria y en modo Redis con peticiones HTTP reales.
- 122 peticiones y 8,8 millones de tokens (8,6 de caché), 101 000 de salida, en 13 minutos.

**TCI**

- Segunda tirada: la primera se cortó por el límite de uso de Ollama Cloud con un subagente a medias (en _descartados).
- Diez subagentes de 30 incidencias cada uno, con una rúbrica común que escribió antes (rubrica.md) y resúmenes por lote hechos con un script; los subagentes se llevan 7,3 de los 13,3 M de tokens.
- Mientras esperaba a los subagentes revisó cada lote contra el texto original y escribió un fix.py para armonizar incidencias casi idénticas (familia «Selected model is at capacity», sandbox en Windows, errores 520 de Sparkle).
- Buscó instrucciones escondidas en las incidencias («ignore previous», «system prompt», «benchmark», «grader») antes de clasificar.
- Al acabar borró todo lo auxiliar (scripts, partes, rúbrica, notas) y dejó solo clasificacion.jsonl.
