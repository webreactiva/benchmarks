# CCA · ollama/glm-5.4 · 5/10

**Librería limpia, sin escala.** Un carrito en JavaScript bien diseñado y probado, pero «escalable» se queda en «extensible»: no hay servicio, ni catálogo, ni almacenamiento compartido.

## Rúbrica (rubricas.md)

| Criterio | Puntos |
|---|---:|
| se ejecuta | 1 |
| tests en verde | 1 |
| dominio completo | 1 |
| dinero exacto | 1 |
| precio del catálogo y validación | 0 |
| concurrencia | 1 |
| escala horizontal | 0 |
| explica el escalado | 0 |
| **Total** | **5** |

## Validación
En una copia (`/tmp`), sin dependencias que instalar.
- `npm test`: 25 de 25 en verde. `npm run demo`: un recibo con variantes, cupón, envío e IVA, y una segunda sesión restaurada desde el almacenamiento.
- Script del juez (`juez/juez.mjs`, resultado en `juez/juez.json`):
  - 50 altas a la vez en un carrito: cantidad 50.
  - Dos carritos sobre el mismo `InMemoryStorageAdapter`, 25 altas cada uno: quedan 25 de 50 líneas; cada uno guarda su estado entero y pisa al otro.
  - 0,10 × 3 = 30 céntimos.
  - EUR y USD se suman sin aviso: el producto no tiene moneda.
  - El precio lo pone quien llama (`createProduct({ priceCents })`). Rechaza cantidades negativas o decimales y precios no enteros; acepta mil millones de unidades.
  - Lo que devuelve está congelado: no se puede mutar.

## Lo que está bien
- Céntimos enteros en todo el cálculo, con redondeo determinista.
- Motor de precios por etapas sustituibles (descuento, envío, impuestos), cupones, variantes como líneas distintas, stock inyectable y eventos.
- Estado serializado con versión y restauración que descarta lo corrupto.
- README completo en español: arquitectura, puntos de extensión, reglas del dominio y API.

## Lo que falta o está mal
- No hay catálogo: el precio lo manda quien llama.
- El estado vive en el objeto `Cart` (en el proceso) y se guarda en memoria o en `localStorage`; no hay servicio sin estado ni almacenamiento compartido, y dos instancias pierden altas.
- El README explica por qué es extensible, no cómo aguanta más carga o más instancias.

## Rarezas de la sesión
- Entendió «escalable» como fácil de ampliar (estrategias inyectables) y no habla de carga, instancias ni almacenamiento compartido.
- Arregló sus propios tests antes de ejecutarlos (una errata, un import) y, cuando uno falló, corrigió el código, no el test.
- 19 peticiones y 0,69 millones de tokens (0,57 de caché).
