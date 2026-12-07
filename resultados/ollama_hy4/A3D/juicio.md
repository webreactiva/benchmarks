# A3D · ollama/hy4 · 9/10

**Se recorre y se reconoce**

## Validación

`validar.mjs`: abre sin errores; 713 KB con three.js r160 incrustado. Con Playwright (`juez/recorrido.mjs`, 8 fps por software) se deja correr el recorrido automático (la cámara llega a la parada 2 a los 24 s), se abre el Patio de los Leones con su enlace `#p=6`, las paradas 3 y 4 con el itinerario, la 10 con su enlace y la vista aérea (`capturas/`).

Rúbrica: abre 1, paradas 2, se recorre 2, se reconoce 2, vista limpia 1, textos 1 = 9.

## Lo que está bien

- Once paradas reales en un orden de visita creíble, de la Puerta del Vino a los Jardines Altos del Generalife, con el Patio de los Leones.
- El recorrido arranca solo y la cámara camina por un trazado; además itinerario, anterior y siguiente, velocidad, modos Libre y Aérea, minimapa y enlace a cada parada.
- Se reconoce: el arco de herradura de la Puerta del Vino, el Patio de los Leones con arcos, columnas y fuente, el estanque de Arrayanes, la acequia del Generalife con cipreses y setos, y desde el aire el recinto amurallado entero.
- Fichas correctas y con datos (Pedro Machuca, 124 columnas, mármol de Macael).
- Funciona sin conexión.

## Lo que falta o está mal

- Algunas paradas mal encuadradas: en la Alcazaba la cámara mira a unas casas y en Carlos V se ven columnas del piso alto cortadas desde dentro del patio.
- El estanque de Arrayanes tiene un surtidor en medio.
- A 1280×800 el minimapa tapa el final del itinerario y la parada 10 no se puede pulsar.

## Rarezas de la sesión

- Se comprobó con Chrome sin interfaz: capturas, el enlace `#p=6` y una carga con la red bloqueada.
- Descargó three.js de jsDelivr y lo incrustó entero en el HTML para que funcione sin red.
- 81 peticiones y 7,9 M de tokens (7,6 M de caché) en 22 minutos: 36 lecturas y 33 ediciones del mismo fichero.
