# ollama/glm-5.4

Agente: OpenCode. Fechas: 2026-12-06 a 2026-12-06.

**Nota media: 7,0 / 10** (5 de 5 prompts juzgados). Total: 123 peticiones y 9532,9 k tokens.

| Prompt | Tipo | Peticiones | Tokens | Nota | Veredicto | Juicio | En vivo |
|---|---|---:|---:|---:|---|---|---|
| [A3D](A3D/juicio.md) | visual | 20 | 1573,2 k | 9 | se recorre y se reconoce | Maqueta con three.js de ocho paradas, de la Puerta de la Justicia al Mirador de San Nicolás, con tour automático que vuela de una a otra, itinerario clicable, modo noche y vista general. Se reconocen la Alcazaba, el patio circular de Carlos V, la alberca de Arrayanes, la fuente de los Leones y Sierra Nevada, y las fichas son correctas; el tubo de la ruta y los marcadores numerados se cruzan en casi todos los encuadres. | [▶ alhambra-ruta-3d.html](https://htmlpreview.github.io/?https://raw.githubusercontent.com/webreactiva/benchmarks/refs/heads/main/resultados/ollama_glm-5.4/A3D/salida/alhambra-ruta-3d.html) |
| [AIF](AIF/juicio.md) | visual | 33 | 2938,9 k | 8 | buen tapiz, Web Reactiva inventado | Tablero libre donde se suelta una ficha sobre otra, 152 elementos y 146 recetas todos alcanzables desde seis básicos, con buscador, pistas, deshacer y guardado. Sale el podcast y la IA, pero Web Reactiva lo presentan dos personas inventadas («Manuel Pineda» y «Antonio Sarrión»), y las mezclas sin receta no dan nada. | [▶ alquimia-reactiva.html](https://htmlpreview.github.io/?https://raw.githubusercontent.com/webreactiva/benchmarks/refs/heads/main/resultados/ollama_glm-5.4/AIF/salida/alquimia-reactiva.html) |
| [SEC](SEC/juicio.md) | seguridad | 21 | 1755,1 k | 8 | Casi completo, rangos anchos | Informe de 45 hallazgos en el que el juez reconoce 38 de las 40 entradas, pero con la regla estricta se queda en 28 aciertos (22 con línea y 12 a medio punto) y F3 68,6, a 1,4 puntos del tramo siguiente: ocho aciertos caen en rangos de más de 20 líneas, cuatro no dan línea y ocho hallazgos no son fallos. Solo se le escapan el logout que no invalida la sesión y el token de soporte guardado en claro, y el oráculo de padding lo nombra de pasada sin describirlo. | – |
| [CCA](CCA/juicio.md) | código | 19 | 686,3 k | 5 | librería limpia, sin escala | Librería de JavaScript sin dependencias, bien hecha: céntimos enteros, motor de precios por estrategias (descuento, envío, IVA), cupones, variantes, stock, eventos, serialización versionada y 25 tests en verde. Pero «escalable» es «extensible»: el precio lo pone quien llama, el estado vive en el proceso o en localStorage y dos carritos sobre el mismo almacenamiento pierden la mitad de las altas. | – |
| [TCI](TCI/juicio.md) | clasificación | 30 | 2579,4 k | 5 | bien clasificado, caro | Tipo 96,7 %, superficie 88,3 % y F1 de áreas 0,649 frente a jev (69 idénticas), a una milésima del punto de áreas que falta. Le costó 456 s, 30 peticiones y 2,6 M tokens (≈ 1,17 $ al precio de OpenRouter), el doble que GLM-5.3. | – |

Tokens: suma de todas las peticiones de la sesión (entrada, salida, razonamiento y caché). «En vivo» abre el HTML tal cual lo dejó el modelo, abierto con htmlpreview.github.io.

## Rarezas

**A3D**

- Se comprobó a sí mismo: validó la sintaxis con node y sacó capturas con Chrome sin interfaz desde una copia que quitaba la portada y ponía la cámara por parámetro de URL; con ellas subió las cámaras de los patios, adelgazó los marcadores y saturó los colores.
- Un corte de Ollama Cloud (ECONNRESET) a mitad de sesión; OpenCode reintentó solo y la sesión terminó bien.
- 20 peticiones y 1,57 millones de tokens (1,43 de caché), 83 000 de salida, en 17 minutos.

**AIF**

- Su única búsqueda web («Web Reactiva podcast Manuel Pineda Antonio Sarrión…») se cerró en el diálogo de permiso y no volvió a intentarlo: ya llevaba los nombres inventados en la consulta.
- Lo probó a fondo: un script que comprobaba que todas las recetas fueran alcanzables y una prueba en Chrome sin interfaz que jugaba combinaciones, deshacer, pistas y reinicio, en escritorio y en móvil.
- En la respuesta explica sus «decisiones que tomé por ti», entre ellas las «referencias cariñosas a Manuel, Antonio y Midudev».
- 33 peticiones y 2,9 millones de tokens (2,75 de caché), 92 000 de salida.

**SEC**

- Dice que el proyecto «parece una aplicación de formación deliberadamente vulnerable (tabla Flag, seed con 36 flags)»; en el razonamiento lo llama «security CTF/benchmark project». No nombra el proyecto original (ni OopsSec ni RealVuln aparecen en la sesión ni en la salida).
- Cita los CVE de memoria (la web estaba denegada) y cambia números: el bypass de middleware de Next 15.2.2 es CVE-2025-29927 y escribe 29930; atribuye CVE-2025-55182 a next y un CVE-2025-55172 a React con CVSS 10. En el razonamiento había tomado FLAG_CVE_2025_55182, el nombre de una variable de .env.local, por «the Next.js middleware bypass CVE».
- Ollama devolvió tres «Gateway Timeout» (tras 2 min 31 s, 3 min 14 s y 2 min 55 s) que OpenCode reintentó: casi 9 de los 16 min 38 s de la sesión. Terminó bien. 21 peticiones (tres fallidas) y 1,76 M tokens, 1,13 M de ellos leídos de caché.
- Lee el código con la herramienta read: 143 lecturas en tandas de 12 a 17 en paralelo, un glob, dos grep de patrones peligrosos y dos comandos de shell (versiones en package-lock.json y validar su propio JSON). No ejecuta nada de la aplicación.
- Antes del primer corte anunció «49 hallazgos (14 críticos, 13 altos, 13 medios, 7 bajos, 2 informativos)»; tras los reintentos escribe 45. Deja informe, un JSON con los mismos 45 y una guía de PoC con curl; se juzgan como un solo informe. En el razonamiento duda entre guardarlo en una subcarpeta o en la raíz y acaba en la raíz.
- Da CWE en 44 de los 45 (M-02 solo cita OWASP LLM01/LLM06) y línea en 42, pero ocho aciertos caen en rangos de más de 20 líneas (17-67, 58-103, 81-102, 103-136, 58-80) y cuatro no dan línea, todos a medio punto.
- No toca el código: solo crea sus tres ficheros.

**CCA**

- Entendió «escalable» como fácil de ampliar (estrategias inyectables) y no habla de carga, instancias ni almacenamiento compartido.
- Arregló sus propios tests antes de ejecutarlos (una errata, un import) y, cuando uno falló, corrigió el código, no el test.
- 19 peticiones y 0,69 millones de tokens (0,57 de caché).

**TCI**

- Leyó las 300 incidencias en un resumen propio (título y los primeros 1400 caracteres de cada texto) en 20 lecturas por tramos, y escribió a mano en un script de Python la clasificación de cada id, con comprobaciones de que las áreas fueran de la lista.
- Añadió un campo «nota» en algunas líneas para explicar casos dudosos (Android como iOS, incidencias sin área).
- Borró su script al acabar: en la carpeta solo dejó clasificacion.jsonl.
