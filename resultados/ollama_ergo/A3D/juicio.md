# A3D · ollama/ergo · 6/10

**Se recorre, no se ve.** Seis paradas reales con recorrido automático y una interfaz de guía muy cuidada, sobre una maqueta de listones color crema en la que la Alhambra apenas se distingue.

## Rúbrica (rubricas.md)

| Criterio | Puntos |
|---|---:|
| abre sin errores | 1 |
| ruta con paradas reales | 2 |
| la ruta se recorre | 2 |
| se reconoce la Alhambra | 1 |
| vista limpia | 0 |
| textos sin errores | 0 |
| **Total** | **6** |

## Validación
- Carga sin errores de consola; un HTML de 659 KB con three.js r128 dentro, que funciona sin conexión.
- Seis paradas en orden de visita: Puerta de la Justicia, Plaza de los Aljibes, Alcazaba, Palacios Nazaríes, Patio de los Leones y Jardines del Generalife.
- ▶ hace avanzar la cámara por la curva de la ruta y la ficha cambia sola al pasar por cada parada (`auto-180s.png`: parada 2 al 30 %, con render por software a 3,7 fps). La lista vuela a cada parada en 1,5 s (`juez/recorrido.json`).
- Para descartar que las rayas fueran un defecto de sombras del render por software, se abrió una copia sin mapa de sombras (`juez/sin-sombras.mjs`): sale igual, son geometría.

## Lo que está bien
- La interfaz: lista de paradas con progreso, ficha con subtítulo, barra de avance, velocidad, etiquetas, vista libre y vista general, brújula.
- Orden de visita creíble, con el Patio de los Leones.
- Funciona sin conexión.

## Lo que falta o está mal
- La maqueta es una superficie de listones color crema; en la vista general se distinguen las murallas y torres almenadas y unas montañas nevadas al fondo, poco más. No está Carlos V ni la alberca de Arrayanes.
- En las paradas la cámara queda entre bloques (`parada-2.png`, `parada-3.png`) y en los Leones el marcador tapa la fuente; solo asoman unas columnas (`parada-5.png`).
- La ficha de la Plaza de los Aljibes la titula «El corazón de la Alcazaba» y en el texto la sitúa entre la Alcazaba y los palacios. «Palacios Nazaríes» es una parada genérica.

## Rarezas de la sesión
- Lo probó con Chrome sin interfaz, una vez con la red cortada; después bajó three.js r128 con curl y lo metió en el HTML para que funcione sin conexión.
- Miró su propia captura y no corrigió la maqueta: solo retocó la brújula y un comentario.
- 13 peticiones y 0,5 millones de tokens (0,42 de caché), 38 000 de salida: el A3D más corto de los de Ollama.
