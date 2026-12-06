El CDN responde y hay Chrome disponible para verificar el resultado. Creo el fichero:

---

Corrijo dos líneas CSS con erratas que se me colaron:

---

Ahora verifico la sintaxis del JavaScript y renderizo capturas con Chrome headless para comprobar el resultado visual:

---

La escena carga correctamente bajo la portada. Para juzgar el aspecto real (sin el velo de la portada) genero una copia de prueba que oculta la portada y posiciona la cámara según un parámetro de URL, y capturo varias vistas:

---

La vista general funciona bien. Detecto dos problemas: la cámara de la parada 5 queda demasiado cerca de un marcador (el "4" gigante) y el conjunto está algo lavado. Reviso el resto de vistas antes de ajustar:

---

Diagnóstico claro: las cámaras de los patios (5 y 6) quedan demasiado bajas y los marcadores son demasiado grandes; el Mirador de San Nicolás con la Sierra Nevada funciona muy bien. Reviso el modo noche y las otras dos vistas:

---

El modo noche queda atmosférico y el Generalife se reconoce bien. Aplico los ajustes: colores más saturados y menos niebla, marcadores y ruta más finos, cámaras de las paradas más altas y mejor encuadradas, ventanas oscuras y un camino de acceso a la Puerta de la Justicia.

---

Vuelvo a generar la copia de prueba y capturo las vistas ajustadas:

---

Los patios ya se ven claros y reconocibles (Arrayanes con su espejo de agua, Leones con la fuente y la selva de columnas, el patio circular de Carlos V). Reviso la vista general, la puerta, la Alcazaba y el Generalife:

---

Todo encaja ya: colores más ricos, camino de acceso, Alcazaba bien encuadrada. Dos retoques finales (encuadre del palacio de Carlos V y marcadores algo más discretos):

---

El patio circular de doble galería de Carlos V ya se aprecia con claridad. Todo verificado.

## Listo: `alhambra-ruta-3d.html`

He creado la ruta 3D en un único fichero, guardado en la carpeta actual:

**`/var/tmp/bench/ws-RgOObTgh/alhambra-ruta-3d.html`**

Basta con abrirlo en el navegador (necesita conexión a internet únicamente para cargar la librería Three.js desde un CDN; todo lo demás va dentro del fichero).

### Qué incluye

**Maqueta 3D esquemática de la Alhambra** sobre la colina de la Sabika, construida de forma procedural:
- La Alcazaba con la Torre de la Vela (con bandera) y la Torre del Homenaje
- La muralla exterior almenada y la Puerta de la Justicia con su arco de herradura
- El Palacio de Carlos V con su patio circular de doble galería de columnas
- El Patio de los Arrayanes con su espejo de agua y la Torre de Comares
- El Patio de los Leones con la fuente de los doce leones y su selva de columnas
- Los jardines del Generalife con la acequia, el pabellón y los naranjos
- Granada a los pies (Albaicín incluido) y la Sierra Nevada nevada al fondo

**Ruta interactiva de 8 paradas** unidas por un hilo dorado por el que viaja un orbe:
Puerta de la Justicia → Alcazaba → Plaza de los Aljibes → Carlos V → Patio de los Arrayanes → Patio de los Leones → Generalife → Mirador de San Nicolás (la vista panorámica clásica).

**Controles:**
- **Tour automático**: la cámara vuela de parada en parada con una ficha explicativa en cada una
- **Itinerario**: clic en cualquier parada para volar hasta ella; botones Anterior/Siguiente
- **Exploración libre**: arrastrar para mirar, rueda para acercar, clic derecho para desplazar (táctil también)
- **Modo noche**: cielo estrellado, luz de luna y ruta iluminada
- **Vista general** para volver al plano de conjunto
- Teclado: `Espacio` pausa/reanuda el tour, `←`/`→` cambian de parada

He verificado la sintaxis y renderizado con Chrome headless desde varios puntos de la ruta, ajustando encuadres y colores hasta que cada patio se reconociera bien.
