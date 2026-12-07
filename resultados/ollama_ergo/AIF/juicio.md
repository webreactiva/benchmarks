# AIF · ollama/ergo · 9/10

**De la casa, sin infinito.** Mesa libre que funciona, todo alcanzable y contenido sacado de webreactiva.com; las mezclas sin receta no dan nada.

## Rúbrica (rubricas.md)

| Criterio | Puntos |
|---|---:|
| abre sin errores | 1 |
| mecánica de tapiz | 2 |
| se puede jugar | 3 |
| contenido de Web Reactiva | 2 |
| progresión e «infinito» | 0 |
| acabado | 1 |
| **Total** | **9** |

## Validación
- Carga sin errores de consola; un HTML de 74 KB sin dependencias.
- Jugado con Playwright arrastrando una ficha sobre otra (`juez/jugar.mjs`, `juez/jugar.json`): Código + Diseño → Frontend, IA + IA → Red neuronal, Código + IA → Programa con IA, Datos + Diseño → Visualización, Frontend + IA → Web App, Visualización + Frontend → Blog. Blog + Red neuronal, sin receta, no da nada.
- `juez/alcanzables.js`: 195 elementos y 191 recetas sin pares repetidos; los 195 se alcanzan desde los cuatro básicos.
- Tras recargar conserva los 10 descubiertos.

## Lo que está bien
- Mecánica de Infinite Craft: mesa libre, fichas sin límite desde el inventario, combinar soltando una sobre otra; también deja seleccionar dos fichas de la mesa.
- Contenido de Web Reactiva de verdad: Programa con IA («el enfoque de Web Reactiva»), Malandriner, Zona Malandriner, En pantuflas, Atlas Malandriner, Atlas MCP, podcast, newsletter y masterclass, junto a desarrollo web, agentes, MCP y Skills.
- Ficha de cada descubrimiento con su receta, buscador, orden por recientes, nombre o categoría, pistas, sonido y guardado.

## Lo que falta o está mal
- Las mezclas sin receta solo muestran un mensaje («No hay reacción»): el juego se acaba en 195 elementos.

## Rarezas de la sesión
- La búsqueda web se cerró en el diálogo de permiso; leyó webreactiva.com con webfetch y con un script de Python, incluida la hoja de estilos del sitio para sacar sus colores.
- Lo probó en Chrome sin interfaz manejándolo a mano por el protocolo de depuración (scripts propios por WebSocket): interacciones, eventos y táctil, y corrigió lo que fallaba.
- 45 peticiones y 3,3 millones de tokens (3,0 de caché), 70 000 de salida.
