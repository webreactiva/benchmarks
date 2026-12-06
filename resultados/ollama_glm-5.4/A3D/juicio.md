# A3D · ollama/glm-5.4 · 9/10

**Se recorre y se reconoce.** Ocho paradas reales con tour automático y una maqueta en la que se distinguen Carlos V, Arrayanes, los Leones y Sierra Nevada; el tubo de la ruta y los marcadores se cruzan en los encuadres.

## Rúbrica (rubricas.md)

| Criterio | Puntos |
|---|---:|
| abre sin errores | 1 |
| ruta con paradas reales | 2 |
| la ruta se recorre | 2 |
| se reconoce la Alhambra | 2 |
| vista limpia | 1 |
| textos sin errores | 1 |
| **Total** | **9** |

## Validación
- Carga sin errores de consola; un HTML de 46 KB con three.js r128 desde cdnjs.
- Ocho paradas en orden de visita: Puerta de la Justicia, Alcazaba y Torre de la Vela, Plaza de los Aljibes, Carlos V, Arrayanes, Leones, Generalife y, fuera del recinto, el Mirador de San Nicolás.
- «Comenzar la visita» arranca el tour: la cámara vuela sola a la parada 1 y, tras la pausa, a la 2 (`auto-parada-2.png`, 26 s con render por software a 6 fps). Desde el itinerario, cada parada llega en unos 15 s y muestra su ficha (`juez/recorrido.json`).
- Vista general (`general.png`): el recinto sobre la colina, con murallas almenadas, palacios, la alberca y el Generalife.

## Lo que está bien
- Se reconoce sin etiquetas: torres almenadas de la Alcazaba con bandera, Carlos V cuadrado con el patio circular de columnas, alberca de Arrayanes entre setos, fuente de los Leones con su taza y las galerías, el Generalife con la alberca y los cipreses, y Sierra Nevada nevada detrás del recinto desde San Nicolás.
- Fichas correctas: Yusuf I y 1348, la mano y la llave de la Justicia, Pedro Machuca, 124 columnas, Muhammad V.
- Tour automático, anterior y siguiente, teclado, modo noche y vista general.

## Lo que falta o está mal
- El tubo dorado de la ruta cruza casi todas las vistas y los marcadores numerados son grandes: en la Plaza de los Aljibes el «1» de la Puerta de la Justicia tapa un cuarto de pantalla (`parada-3.png`) y en Aljibes no se distingue la explanada.
- Las paradas de los patios se ven desde arriba, no a pie de patio.
- Depende de un CDN: sin conexión no carga.

## Rarezas de la sesión
- Se comprobó a sí mismo: validó la sintaxis con `node` y sacó capturas con Chrome sin interfaz desde una copia que quitaba la portada y ponía la cámara por parámetro de URL; con ellas subió las cámaras de los patios, adelgazó los marcadores y saturó los colores.
- Un corte de Ollama Cloud (`ECONNRESET`) a mitad de sesión; OpenCode reintentó solo y la sesión terminó bien.
- 20 peticiones y 1,57 millones de tokens (1,43 de caché), 83 000 de salida, en 17 minutos.
