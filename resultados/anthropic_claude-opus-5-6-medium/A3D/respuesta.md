Miro primero qué herramientas hay para construirlo y probarlo.

---

La geometría sale mejor de datos reales que de memoria. Pruebo si puedo sacar las plantas de OpenStreetMap y el relieve.

---

Hay datos: OSM real y teselas de elevación. Veo qué contienen.

---

¡1055 partes de edificio! Alguien ha modelado la Alhambra al detalle en OSM. Sigo mirando.

---

Las plantas están muy completas; las alturas («10 m» para todas las torres) son relleno y las pondré yo. Dibujo un plano para entender la planta y bajo el relieve.

---

Con esto sí: plantas reales, relieve y senderos reales. Bajo además el Albaicín y Sierra Nevada para el fondo, y miro árboles, escaleras y caminos.

---

Con renderizado por software, el bucle continuo se come la prueba. Paro esa ejecución y cambio el método: dibujar un solo fotograma por estado, con límite de tiempo y varias capturas en paralelo.

---

Ahora cada fotograma tarda unos 5 s. Lanzo tres grupos en paralelo para ver todas las paradas.

---

Ya se ve la panorámica de San Nicolás con la sierra al fondo. Compruebo si la franja está en el propio lienzo o es cosa de la captura sin GPU, y aclaro la bruma. Todo en paralelo.

---

La ruta en 3D está hecha en un solo fichero, `alhambra.html` (unos 1,6 MB). Funciona sin conexión: ábrelo con doble clic en el navegador.

**Qué contiene**
- Un recorrido de 1,84 km con 14 paradas, desde la Puerta de la Justicia hasta la Escalera del Agua. Pasa por la Alcazaba, Carlos V, los Palacios Nazaríes, el Partal y el Generalife.
- Cada parada tiene un texto breve y un detalle en el que fijarse.
- El terreno, con Sierra Nevada al fondo, sale de datos reales de elevación. Las plantas de los edificios, las murallas y los caminos salen de OpenStreetMap.

**Cómo se usa**
- **Empezar el recorrido** inicia la visita guiada. La barra inferior muestra el perfil de alturas, y cada estrella lleva a una parada.
- **Vuelo** sigue la ruta desde el aire, **A pie** la recorre a la altura de los ojos y **Libre** deja mover la cámara a tu gusto.
- El control **Hora** cambia la luz, incluida la noche con los monumentos iluminados.

**Qué no es exacto**
- Las alturas de torres y edificios y la decoración de fachadas e interiores son aproximaciones mías, no un levantamiento arquitectónico.
- El extremo oeste de la ciudad baja es relleno inventado, y los leones de la fuente están muy simplificados.
- Los textos y las fechas los escribí de memoria. Contrástalos si vas a publicarlo o a usarlo en una visita.

**Qué he comprobado**
- Revisé imágenes de las paradas en vuelo y a pie, de noche y en tamaño móvil. También probé los controles, sin errores.
- Lo hice en un equipo sin tarjeta gráfica, así que no he podido medir la fluidez. La escena es pesada (1,7 millones de triángulos; 1,4 en móvil), y en un equipo modesto podría ir lenta, aunque la resolución se ajusta sola.
