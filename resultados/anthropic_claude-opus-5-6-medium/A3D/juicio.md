# A3D · claude-opus-5-6 · 9/10

**La Alhambra con planos reales.** Catorce paradas de la Puerta de la Justicia a la Escalera del Agua sobre las plantas de OpenStreetMap y el relieve real, con vuelo, paseo a pie que entra en los palacios y cámara libre. Se reconoce al primer vistazo; el fallo es que el vuelo, que es la vista de partida, deja Leones, Comares y Dos Hermanas escondidos bajo sus tejados.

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
- `validar.mjs`: carga sin errores de consola ni peticiones externas; 1,6 MB con three.js, tipografías y mapa dentro.
- `juez/recorrido.cjs vuelo|pie`: las 14 paradas llevan la cámara a su sitio en los dos modos. Los botones de Arrayanes y Leones están medio tapados por el de al lado en la barra: el centro del botón pulsa otra parada, así que el juez los activó por código.
- `juez/recorrido.cjs tour`: la visita guiada llega de la primera a la última parada en los dos modos. Se probó en una copia con el reloj simulado, porque sin GPU cada fotograma tarda segundos.
- Muros, con rayos entre posiciones seguidas de la cámara: en vuelo, 0 cruces en 897 tramos. A pie, 6 o 7 en unos 900: tres quedan ocultos por el fundido a negro de la subida a la Torre de la Vela; los demás son roces antes de la torre, al salir de Carlos V y en el Generalife.

## Lo que está bien
- Se reconocen la silueta desde San Nicolás con Sierra Nevada, la Alcazaba, el cuadrado con patio circular de Carlos V, la Torre de Comares sobre los Arrayanes, la fuente de los Leones, el Partal y la Acequia con surtidores.
- Las plantas, las murallas y los caminos salen de OpenStreetMap, con su atribución en pantalla, y el terreno de datos de elevación.
- A pie se entra en el Cuarto Dorado, Comares y Dos Hermanas, con zócalos de alicatado, yeserías y franjas de escritura.
- Perfil de alturas de la ruta como barra de navegación, control de la hora y un «Fíjate en» por parada.
- Fichas correctas: 1348 y Yusuf I, 1527 y Machuca, 124 columnas, el Partal como casa particular hasta 1891 y su cúpula en Berlín.

## Lo que falta o está mal
- En vuelo, los tejados tapan lo que cuenta la ficha en Leones, Comares y Dos Hermanas, y un árbol tapa la Puerta del Vino. Hay que pasar a «A pie» para verlo.
- La visita guiada se salta la pausa de algunas paradas: si un fotograma deja la cámara a menos de 1 cm de la parada, el código la da por pasada. Con 60 fotogramas por segundo simulados, en vuelo no paró en la 1, la 4 ni la 9.
- Por lo mismo, a pie a 60 fotogramas por segundo llegó al final y el botón siguió en marcha.
- Los leones de la fuente son bloques (lo avisa en el chat).

## Rarezas de la sesión
- En vez de modelar de memoria, descargó de OpenStreetMap la planta de la Alhambra (1055 partes de edificio) y las teselas de elevación, y dibujó planos para entenderla antes de construir.
- Se quedó sin contexto a los 19 minutos: Claude Code compactó la conversación (222 k tokens) y terminó la prueba sobre el resumen. Esa llamada (192 k tokens) no entra en el total apuntado.
- 2,83 M de tokens en 24 peticiones y 23 minutos, el triple que Sonnet 5.6 (951 k en 11), para la misma nota.
- Su propia prueba dibujaba un fotograma por parada, así que no pudo ver que la visita guiada se salta pausas.
- Avisa de lo que no comprobó: la fluidez con tarjeta gráfica y las fechas, escritas de memoria. Dejó en el HTML su gancho de pruebas `window.__prueba`.
