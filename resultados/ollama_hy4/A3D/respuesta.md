Voy a crear un único archivo HTML autocontenido con una recreación 3D estilizada de la Alhambra y un recorrido guiado por sus paradas más emblemáticas. Primero reviso la carpeta de trabajo.

---

La carpeta está vacía. Creo ahora `alhambra-3d.html` con toda la escena, la ruta animada, etiquetas, plano y controles en un solo fichero.

---

Ahora reviso y corrijo varios detalles de la escena (arcos, pabellones abiertos, terreno, muros y sincronización de etiquetas).

---

Ahora valido la sintaxis del JavaScript del módulo y la estructura del HTML.

---

Chrome está disponible y hay conexión con el CDN. Voy a probar la página en un navegador headless para verificar que la escena se renderiza y capturar una imagen.

---

La escena se renderiza correctamente. La captura salió con la cámara inicial (el tiempo virtual de Chrome congela `getDelta`), así que hago una segunda prueba simulando frames reales para ver la vista a pie de la ruta.

---

La vista a pie revela que la cámara queda demasiado pegada a algunos muros. Voy a inspeccionar varias paradas de forma determinista antes de ajustar.

---

La escena funciona, pero detecto tres problemas: la Puerta del Vino y un muro bloquean la cámara, una parada cae justo en la pared de una sala y los árboles aleatorios pueden crecer sobre el trazado. Los corrijo.

---

Regenero la copia de prueba y reviso las 11 paradas de forma determinista con las correcciones aplicadas.

---

Las paradas 7, 8, 9 y 11 quedan encerradas por muros. Convierto esos pabellones en estructuras abiertas y elevo el mirador final.

---

Añado una orientación de cámara por parada (giro suave hacia lo que realmente debe mirarse en cada punto) y barridos panorámicos más amplios en los miradores.

---

La vista aérea y el Patio de los Arrayanes quedan muy bien. Amplío el pasillo despejado alrededor de la ruta para que ningún árbol tape la mirada en los miradores.

---

La página ya funciona sin errores. Para que el fichero sea realmente autónomo (también sin internet), voy a comprobar si puedo incrustar Three.js como respaldo dentro del propio HTML.

---

Ambos métodos funcionan en `file://`. Incrusto la librería como fuente principal (con los CDN como respaldo), de modo que el HTML sea verdaderamente autónomo y funcione sin conexión.

---

Prueba final: cargo la página con la red bloqueada para verificar que funciona totalmente sin conexión.

---

Listo. He guardado un único archivo en la carpeta actual:

**`/var/tmp/bench/ws-usNO6UCn/alhambra-3d.html`** (713 KB, se abre con doble clic en cualquier navegador moderno).

### Qué incluye
- **Recreación 3D estilizada** de la colina de la Sabika: murallas y torres almenadas, Alcazaba y Torre de la Vela, Puerta del Vino con arco de herradura, Palacio de Carlos V y su patio circular, Patio de los Arrayanes con estanque, Torre de Comares, Patio de los Leones con fuente y columnatas, salas abovedadas, Mirador de Lindaraja, Generalife con acequia, cipreses, el Darro y Sierra Nevada al fondo.
- **Ruta animada de 11 paradas** con cámara que camina, se detiene y gira suavemente en cada punto, con ficha explicativa en español, trazado luminoso y marcadores.
- **Controles**: play/pausa, parada anterior/siguiente, velocidad, modo continuo, *Ruta / Libre / Aérea*, etiquetas 3D clicables, minimapa interactivo, pantalla completa y atajos de teclado (`Espacio`, `←/→`, `R`, `F`, `A`, `L`).
- **Enlace directo** a una parada: `alhambra-3d.html#p=6`.

### Autonomía y verificación
Three.js (r160, MIT) va **incrustado en el propio HTML**, así que funciona **sin conexión**; los CDN quedan solo como respaldo. Lo he probado en Chrome con la red bloqueada: la escena arranca, se generan las 11 etiquetas, el enlace `#p=6` carga la parada correcta y **no hay errores de consola**.

Es una recreación artística: las proporciones y posiciones son orientativas, no un plano topográfico real.
