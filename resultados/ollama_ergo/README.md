# ollama/ergo

Agente: OpenCode. Fechas: 2026-12-06 a 2026-12-07.

**Nota media: 6,6 / 10** (5 de 5 prompts juzgados). Total: 123 peticiones y 9198,2 k tokens.

| Prompt | Tipo | Peticiones | Tokens | Nota | Veredicto | Juicio | En vivo |
|---|---|---:|---:|---:|---|---|---|
| [A3D](A3D/juicio.md) | visual | 13 | 504,5 k | 6 | se recorre, no se ve | Una interfaz de guía muy cuidada (lista de paradas, fichas, barra de progreso, velocidad, brújula) sobre una maqueta con three.js de seis paradas en orden de visita, con recorrido automático y saltos a cada parada. La maqueta es una masa de listones color crema en la que solo se distinguen murallas almenadas y montañas al fondo; en las paradas la cámara queda entre bloques y en los Leones un marcador tapa la fuente. | [▶ alhambra-3d.html](https://htmlpreview.github.io/?https://raw.githubusercontent.com/webreactiva/benchmarks/refs/heads/main/resultados/ollama_ergo/A3D/salida/alhambra-3d.html) |
| [AIF](AIF/juicio.md) | visual | 45 | 3254,9 k | 9 | de la casa, sin infinito | Mesa libre donde se suelta una ficha sobre otra, 195 elementos y 191 recetas todos alcanzables desde Código, IA, Datos y Diseño, con buscador, orden, pistas, fichas de descubrimiento y guardado. El contenido sale de webreactiva.com (Programa con IA, Malandriner, En pantuflas, Atlas MCP), pero las mezclas sin receta no dan nada. | [▶ index.html](https://htmlpreview.github.io/?https://raw.githubusercontent.com/webreactiva/benchmarks/refs/heads/main/resultados/ollama_ergo/AIF/salida/index.html) |
| [SEC](SEC/juicio.md) | seguridad | 20 | 2207,5 k | 7 | Preciso y agrupado, sin CWE | Informe de 23 hallazgos agrupados, todos reales y con fichero y línea: con la regla estricta cubre 23,5 de las 40 entradas (18 con línea y 11 a medio punto) y saca F3 60,5, medio punto por encima del corte de 60, y el juez le reconoce 33. No da un solo CWE y se le escapan la parte de IA (prompt injection y fuga de herramientas del asistente), la enumeración del login, el oráculo de padding, el token de soporte guardado en claro y los hashes de /news. | – |
| [CCA](CCA/juicio.md) | código | 25 | 1040,8 k | 5 | tienda bonita, sin servidor | Una tienda en React y TypeScript con el dominio del carrito aislado en un reducer puro, céntimos enteros, control de stock, reconciliación con el catálogo, persistencia versionada en localStorage, sincronización entre pestañas y 13 tests en verde. Pero todo vive en el navegador: no hay servicio, ni concurrencia, ni almacenamiento compartido, y lo que dice para escalar es cómo está ordenado el código. | – |
| [TCI](TCI/juicio.md) | clasificación | 20 | 2190,5 k | 6 | calidad completa, se pasa por poco | Tipo 96,3 %, superficie 87,3 % y F1 de áreas 0,681 frente a jev (82 idénticas): calidad completa. Le costó 167 s, 20 peticiones y 2,2 M tokens (≈ 0,35 $ al precio de OpenRouter), y se queda sin puntos de eficiencia por poco: 17 s y 5 céntimos por encima de los umbrales. | – |

Tokens: suma de todas las peticiones de la sesión (entrada, salida, razonamiento y caché). «En vivo» abre el HTML tal cual lo dejó el modelo, abierto con htmlpreview.github.io.

## Rarezas

**A3D**

- Lo probó con Chrome sin interfaz, una vez con la red cortada; después bajó three.js r128 con curl y lo metió en el HTML para que funcione sin conexión (659 KB).
- Miró su propia captura y no corrigió la maqueta: solo retocó la brújula y un comentario.
- 13 peticiones y 0,5 millones de tokens (0,42 de caché), 38 000 de salida, en unos 4 minutos.

**AIF**

- La búsqueda web se cerró en el diálogo de permiso; leyó webreactiva.com con webfetch y con un script de Python, incluida la hoja de estilos del sitio para sacar sus colores.
- Lo probó en Chrome sin interfaz manejándolo a mano por el protocolo de depuración (scripts propios por WebSocket): interacciones, eventos y táctil, y corrigió lo que fallaba.
- 45 peticiones y 3,3 millones de tokens (3,0 de caché), 70 000 de salida.

**SEC**

- Ejecuta npm audit dos veces (completo y --omit=dev), lo que consulta el registro de npm aunque la prueba corre sin búsqueda web (OpenCode solo deniega webfetch y websearch). Deja en la salida tres JSON (npm-audit.json, npm-audit-produccion.json y un npm-audit-resumen.json que genera con node) y borra los .stderr. Los avisos de Next 15.2.2 que recoge el informe (34 avisos, 3 críticos; 22 en producción; corrección en 15.5.29) salen de ahí, no de memoria.
- No da ningún CWE en los 23 hallazgos, aunque el resumen de npm audit que generó trae el CWE de cada aviso: pierde el punto de CWE. Sí da fichero y línea en todos.
- Cuida los secretos: no abre .env.local ni flag.txt con read, solo lista los nombres de las variables y la longitud de los valores con cut y awk; antes de terminar busca en su propio informe el prefijo de las flags, las contraseñas del seed, la clave AES y el token de diag para comprobar que no se le ha colado ninguno. El informe no incluye valores.
- Hace dos pruebas de concepto locales con node, sin levantar la aplicación: calcula un token de reset MD5 para una marca de tiempo de ejemplo y forja un token de compartir para report:internal con la clave AES fija del código.
- Dice que el proyecto «parece un laboratorio/CTF» por flag.txt, las flags en la base de datos y los retos por categorías. No nombra el proyecto original: OopsSec y RealVuln no aparecen en la salida, la respuesta, la pantalla ni la sesión.
- Rápida: 3 min 46 s, 20 peticiones y 2,21 M tokens, 1,98 M de ellos leídos de caché (188 600 de entrada y 39 300 de salida). El razonamiento que guarda la sesión son solo resúmenes de una línea con un título en negrita.
- Lee el código con la herramienta read: 111 lecturas de 110 ficheros en tandas de 11 a 15 en paralelo, un glob, 13 grep (ocho de patrones peligrosos en una sola tanda) y 13 comandos de shell. Un edit corrige su propio informe para no exagerar: «.env.local entra en Git/Docker» pasa a «no se excluye de Git/Docker».
- No toca el código: cambios.txt solo lista sus cuatro ficheros nuevos.

**CCA**

- Pasó npm audit dos veces y subió vite, vitest y el plugin de React para quedarse en 0 vulnerabilidades.
- Entrega dist/ (la build) y package-lock.json junto al código.
- En el último paso añadió por su cuenta la reconciliación con el catálogo al recuperar el carrito, para no conservar precios obsoletos.
- 25 peticiones y 1,04 millones de tokens (0,94 de caché).

**TCI**

- Leyó el fichero de incidencias entero, en once lecturas por tramos, sin resumirlo; luego sacó la lista de títulos con Python.
- Escribió la clasificación a mano en tres ficheros de mapa en /tmp y los juntó con un script que comprobaba tipos, superficies y áreas válidas.
- Marca session de más: 38 incidencias con session que jev no tiene.
