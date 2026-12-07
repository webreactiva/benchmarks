# A3D · ollama/gemma4:31b · 3/10

**Cilindros en un plano**

## Validación

`validar.mjs`: abre sin errores, con three.js r128 y OrbitControls de CDN. Con Playwright (`juez/recorrido.mjs`, 60 fps) se pulsa cada parada y se captura cuando la cámara se para (`capturas/parada-1.png` a `parada-5.png`); luego se gira con el ratón.

Rúbrica: abre 1, paradas 2, se recorre 2, se reconoce 0, vista limpia 0, textos 1 = 6; con 0 en «se reconoce», el tope la deja en 3.

## Lo que está bien

- Cinco paradas reales, con el Patio de los Leones: Puerta de la Justicia, Comares, Leones, Generalife y Alcazaba.
- Cada botón mueve la cámara con suavidad hasta su parada y enseña una ficha corta y correcta.

## Lo que falta o está mal

- No hay nada de la Alhambra: un plano verde, cinco cilindros rojos con una esfera dorada y una línea blanca entre ellos.
- La cámara mira siempre al centro del mapa, no a la parada: en el Generalife el marcador ni sale en pantalla.
- El giro con el ratón se deshace: el bucle de animación lleva la cámara a su sitio en cada fotograma.
- La Alcazaba va al final, de vuelta desde el Generalife.

## Rarezas de la sesión

- Dos peticiones y 15 700 tokens: escribió el fichero de una vez y contestó, sin abrirlo ni comprobarlo.
- La respuesta promete controles para rotar la vista que en la práctica no funcionan.
