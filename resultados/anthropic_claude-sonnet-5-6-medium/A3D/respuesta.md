Voy a crear un recorrido 3D por la Alhambra en un único HTML. Antes miro qué herramientas tengo para construirlo y probarlo.

---

Tengo Node y Chrome, así que puedo empaquetar Three.js dentro del HTML (funcionará sin conexión) y probarlo con capturas antes de entregarlo.

---

La primera compilación funciona sin errores y sin peticiones externas. La prueba de colisiones detecta 4 puntos donde la ruta atraviesa geometría. Los corrijo y reviso las capturas.

---

Ya no hay colisiones ni errores. Reviso las imágenes.

---

He creado **`alhambra-3d.html`** en la carpeta actual. Ábrelo con doble clic: es un solo fichero de unos 600 KB que funciona sin conexión.

**Qué incluye**
- **Recorrido guiado de 13 paradas**, con un texto en cada una: Puerta de la Justicia, Alcazaba, Carlos V, Comares, Arrayanes, Leones, Abencerrajes, Dos Hermanas, Partal y Generalife, entre otras.
- **Paseo libre** con WASD o flechas (botones en pantalla para moverse) y colisiones con los muros.
- **Vista aérea** que puedes girar y acercar, y en la que puedes pulsar el número de una parada para ir allí.
- **Ambiente:** plano con tu posición, control de la hora del día, reflejos en las albercas, surtidores, el Albaicín y Sierra Nevada.

**Controles:** pulsa **▶ Iniciar** (o la barra espaciadora) para que avance solo, y arrastra para mirar alrededor.

**Comprobaciones:** lo probé en Chrome sin pantalla, sin errores ni peticiones externas. Revisé capturas de las paradas, y la ruta guiada no atraviesa ningún muro. El avance automático lo probé de la primera a la segunda parada, no el recorrido entero. No he podido medir la fluidez con una tarjeta gráfica real, y la vista de móvil solo está simulada.

**Es una recreación estilizada, no un modelo fiel:** las proporciones, distancias y decoración son aproximadas, y algunos espacios están simplificados. Los datos históricos de las fichas salen de mi conocimiento y no los he contrastado con fuentes; revísalos si vas a usarlo para algo público o educativo.

En `fuentes/` está el código por separado, por si quieres cambiar textos, paradas o edificios. Se vuelve a generar el HTML con `npm install && npm run build` dentro de esa carpeta.
