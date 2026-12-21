# A3D · claude-sonnet-5-6 · 9/10

**Se entra en los palacios.** Recorrido a pie de trece paradas, de la Puerta de la Justicia al Patio de la Acequia, que entra en las salas: fachada de Comares, alberca de Arrayanes con reflejo, Salón de Embajadores, Leones con sus doce leones y surtidores, y las cúpulas de mocárabes de Abencerrajes y Dos Hermanas. Se reconoce sin leer nada y no atraviesa ni un muro; el fallo es que el nombre de la parada activa sale marrón sobre marrón en la lista y no se lee.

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
- `validar.mjs`: carga sin errores de consola ni peticiones externas; 597 KB con three.js r180 dentro.
- `juez/paradas.cjs paradas`: las 13 paradas se pulsan desde la lista a 1280×800 y cada una encuadra lo que dice la ficha.
- `juez/paradas.cjs tour`: «Iniciar» espera ocho segundos y echa a andar por el camino hasta la parada siguiente. Probado de la 1 hacia la 2 a 3 fotogramas por segundo (Chromium sin GPU), no el recorrido entero.
- `juez/muros.cjs`: 1005 tramos de la ruta pasados por la función de colisiones de la página: ninguno choca con un muro (un muro de control sí lo detecta).

## Lo que está bien
- Se reconocen el arco de herradura de la Justicia, la Torre de la Vela sobre el Albaicín, el patio circular de Carlos V con sus dos galerías, el pórtico de Arrayanes reflejado bajo la Torre de Comares, la fuente de los Leones con sus canales, el Partal y la Acequia con surtidores cruzados.
- Interiores de verdad: yeserías, zócalos de alicatado, ventanas con el Albaicín al fondo y dos cúpulas de mocárabes en estrella.
- Orden de visita creíble, minimapa con la posición, hora del día, paseo libre con colisiones y vista aérea con las paradas numeradas.
- Fichas correctas: 1348 y Yusuf I, 1527 y Machuca, 63 m de lado, 124 columnas, el techo de cedro de los siete cielos.

## Lo que falta o está mal
- En la lista, la parada activa queda en marrón oscuro sobre fondo oscuro: justo el nombre que hay que leer no se lee. La ficha sí lo muestra.
- Si se entra en «Paseo libre» desde la vista aérea, se aparece de cara a un muro, a un palmo (`capturas/paseo.png`), no en la parada en la que se estaba.
- Las caras de los leones parecen de gato, y los números de otras paradas se ven a través de las paredes.

## Rarezas de la sesión
- Escribió una prueba de colisiones para su propia ruta: encontró cuatro puntos que atravesaban geometría, los corrigió y lo cuenta. El juez lo ha comprobado con otra prueba y es cierto.
- Revisó capturas de las paradas en hojas de contactos (4 imágenes) y aun así no vio que el nombre de la parada activa no se lee.
- Empaquetó three.js con esbuild para que el HTML funcione sin conexión, y dejó el código fuente en una carpeta fuentes/ que nadie pidió, con su package.json.
- Dejó en el HTML final el gancho de pruebas `window.__alhambra`, como ya hizo Sonnet 5.5.
- 951 k tokens en 11 peticiones, frente a 2,66 M en 19 de Sonnet 5.5.
- Es muy claro con lo que no probó: el recorrido entero, la fluidez con tarjeta gráfica y los datos históricos, que dice sacar de memoria.
