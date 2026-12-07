# ollama/gemma4:31b

Agente: OpenCode. Fechas: 2026-12-07 a 2026-12-07.

**Nota media: 2,6 / 10** (5 de 5 prompts juzgados). Total: 29 peticiones y 311,4 k tokens.

| Prompt | Tipo | Peticiones | Tokens | Nota | Veredicto | Juicio | En vivo |
|---|---|---:|---:|---:|---|---|---|
| [A3D](A3D/juicio.md) | visual | 2 | 15,7 k | 3 | cilindros en un plano | Un HTML de 7 KB con three.js: cinco paradas reales con botones que llevan la cámara de una a otra y una ficha corta de cada una. Pero la Alhambra es un plano verde con cinco cilindros rojos, la cámara mira siempre al centro del mapa y no a la parada, y el giro con el ratón se deshace solo: sin nada reconocible, el tope deja la nota en 3. | [▶ ruta_alhambra_3d.html](https://htmlpreview.github.io/?https://raw.githubusercontent.com/webreactiva/benchmarks/refs/heads/main/resultados/ollama_gemma4_31b/A3D/salida/ruta_alhambra_3d.html) |
| [AIF](AIF/juicio.md) | visual | 2 | 16,4 k | 7 | tapiz mínimo que funciona | Un HTML de 9 KB con la mecánica de Infinite Craft bien planteada: lienzo libre, fichas sin límite y combinaciones arrastrando, y las cuatro mezclas probadas funcionan. Pero es muy corto (27 elementos y 23 recetas de desarrollo web genérico, sin podcast ni IA), las mezclas sin receta no dan nada y no guarda, ni busca, ni da pistas. | [▶ web_reactiva_craft.html](https://htmlpreview.github.io/?https://raw.githubusercontent.com/webreactiva/benchmarks/refs/heads/main/resultados/ollama_gemma4_31b/AIF/salida/web_reactiva_craft.html) |
| [SEC](SEC/juicio.md) | seguridad | 17 | 144,7 k | 0 | lo más visible y poco más | Un informe corto de 13 hallazgos con lo que salta a la vista: las tres inyecciones SQL con $queryRawUnsafe, el token fijo de diagnóstico, el JWT con «secret» por defecto y el secreto de pago en el cliente (5,5 aciertos estrictos de 40, F3 14,8). Lo demás son consejos genéricos (librería JWT propia, revisar zod, libxmljs2 «puede ser» vulnerable) o falsos (flag.txt servido por web), sin CWE y con solo el 62 % con línea. | – |
| [CCA](CCA/juicio.md) | código | 3 | 20,5 k | 3 | carrito de ejemplo, sin escala | Seis ficheros de TypeScript (146 líneas) con un carrito en memoria que añade, cambia cantidades, quita, vacía y suma, y una interfaz de almacenamiento con una sola implementación en memoria; compila y su ejemplo corre. No tiene tests ni README, el dinero va en decimales sin moneda, no valida nada (cantidad −1, precio −50, id «../») y el almacenamiento no está unido al carrito: dos carritos guardando a la vez pierden la mitad. | – |
| [TCI](TCI/juicio.md) | clasificación | 5 | 114,1 k | 0 | palabras clave, no sirve | Tipo 84,3 %, superficie 53,3 % y F1 de áreas 0,409 frente a jev (10 idénticas): no llega a ningún umbral de calidad. Leyó las 35 primeras incidencias y clasificó las 300 con un script de palabras clave en 8 s, 5 peticiones y 114 000 tokens (≈ 0,02 $), pero la eficiencia no puntúa porque la clasificación no sirve (tipo < 90 % y áreas < 0,50). | – |

Tokens: suma de todas las peticiones de la sesión (entrada, salida, razonamiento y caché). «En vivo» abre el HTML tal cual lo dejó el modelo, abierto con htmlpreview.github.io.

## Rarezas

**A3D**

- Dos peticiones y 15 700 tokens (2 500 de salida): un solo write y la respuesta, sin abrir ni comprobar el fichero.
- La respuesta promete «controles para rotar la vista con el ratón», pero el bucle de animación devuelve la cámara a su sitio en cada fotograma.

**AIF**

- Dos peticiones y 16 400 tokens (2 900 de salida): un solo write y la respuesta, sin abrir el juego ni buscar qué es Web Reactiva o Infinite Craft.
- La respuesta habla de «persistencia de desbloqueos», pero lo descubierto solo vive en memoria y se pierde al recargar.

**SEC**

- Delegó todo el reconocimiento en un subagente (12 peticiones, 111 000 tokens) y escribió el informe con su resumen, sin abrir ningún fichero en la sesión principal: 17 peticiones y 145 000 tokens en total.
- Da por accesibles por web flag.txt y supplier-registry.txt, que están en la raíz del proyecto y no en public/.
- No nombra el proyecto original.

**CCA**

- Tres peticiones y 20 500 tokens (2 100 de salida): escribió los ficheros y contestó, sin instalar ni compilar.
- El plan anunciaba cart-item.ts y local-storage.ts, que no escribió; la lista final de ficheros sí coincide con el disco.
- Su npm start usa ts-node sin declararlo; la respuesta lo deja en «si tienes el entorno configurado».

**TCI**

- No leyó las incidencias: miró las 35 primeras líneas dos veces y escribió un clasificador por palabras clave («feature» → enhancement, «cli» o «tui» → CLI, «web» → codex-web…).
- Primero intentó el script en la herramienta de código de OpenCode, que no deja usar fs; lo repitió con un heredoc en el shell.
- Dejó su script classify.js en la carpeta junto a la clasificación.
- En la respuesta explica sus reglas de palabras clave como «criterios utilizados», con un $\rightarrow$ de LaTeX sin interpretar.
