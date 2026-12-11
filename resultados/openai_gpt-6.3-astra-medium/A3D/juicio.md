# A3D · gpt-6.3-astra (medium) · 7/10

**Maqueta limpia, Leones sin parada**

## Nota del autor

**7/10**, nota definitiva de Daniel Primo. Ni Patio de los Leones, ni varios puntos significativos, ni un gran realismo.

La rúbrica le daba 9/10.

## Validación

- `validar.mjs`: sin errores de consola. Un único HTML de 513 KB.
- `juez/recorrer.cjs`: «Siguiente» parada a parada y captura de cada una. El recorrido automático va por la parada 3 a los 21 s.
- Cuatro fotogramas de cada vuelo: la cámara no atraviesa muros ni tejados.

Rúbrica: abre 1, ruta 1, se recorre 2, se reconoce 2, vista limpia 2, textos 1 = 9.

## Lo que está bien

- Se reconoce sin etiquetas: la Torre de la Vela con su bandera y la Alcazaba, el palacio cuadrado de Carlos V con su patio circular de dos pisos de columnas, la alberca de Arrayanes junto a la torre de Comares, el patio de los Leones con su fuente, la alberca del Partal y la acequia del Generalife entre flores.
- La cámara vuela a cada parada. Hay botones, etiquetas en la escena, flechas del teclado y recorrido automático; además se gira y tiene zoom.
- Edificios cerrados y con volumen, con sombras, y encuadres desde arriba que dejan ver los patios.
- Textos cortos y correctos.

## Lo que falta o está mal

- El Patio de los Leones no es una parada: comparte la de Palacios Nazaríes con Arrayanes. La rúbrica deja la ruta en 1 punto.
- Solo cinco paradas. Faltan la Puerta de la Justicia y Sierra Nevada.
- La fuente de los Leones es un disco sin leones y los pórticos son columnas sin arcos, aunque el texto del Partal habla de cinco arcos.
- La franja clara de la cabecera vela lo más alto de la escena, como la torre de Comares.

## Rarezas de la sesión

- El sandbox no le deja abrir Chrome: pide permiso para salir de él, se lo rechazan y lo comprueba por código (posición de las etiquetas en cuatro tamaños de pantalla). Lo dice en la respuesta.
- Consulta en la web del Patronato las zonas de visita antes de elegir las paradas.
- Empaqueta three.js con esbuild en el HTML (513 KB) para que funcione sin conexión, y añade su licencia.
- Aparta su carpeta de compilación a su HOME en vez de borrarla: no queda nada suelto en la entrega.
