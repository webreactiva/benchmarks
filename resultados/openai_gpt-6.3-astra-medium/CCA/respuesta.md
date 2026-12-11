Voy a revisar la carpeta actual para ver si hay un proyecto que ampliar y decidir cómo implementar y probar el carrito.

---

La carpeta está vacía. Voy a crear una tienda de ejemplo en español con un carrito persistente, una API en Node.js y SQLite. El servidor calculará los importes y comprobará el stock. La compra será simulada, sin cobros reales.

---

Ya está implementada la lógica del servidor. Cada cambio comprueba la versión del carrito para evitar que una pestaña sobrescriba los cambios de otra. Ahora voy a conectar la interfaz y crear ilustraciones locales para los productos.

---

El catálogo y el carrito ya están conectados. He incluido tres productos de muestra en los carritos nuevos para que se puedan probar enseguida los controles y el cálculo del envío. También he añadido la opción `DEMO=0` para empezar con el carrito vacío.

---

El entorno bloqueó la apertura de Chrome y la solicitud de aprobación falló. Voy a comprobar las interacciones con un navegador simulado y a probar la API con solicitudes reales. Quedará pendiente la revisión visual en Chrome.

---

Las cinco pruebas automatizadas han pasado, incluidas las de escrituras simultáneas y reversión del pedido si falta stock. También he comprobado el flujo de compra en el DOM simulado. Voy a reducir los datos que se leen y envían al cambiar cantidades para que esas operaciones dependan del tamaño del carrito.

---

He implementado el **carrito de la compra** y guardado todo en la carpeta actual.

- Catálogo con búsqueda, filtros y favoritos.
- Carrito persistente con gestión de cantidades.
- Cálculo automático de precios y gastos de envío.
- Control de stock y operaciones concurrentes.
- Interfaz adaptable a móviles y escritorio.
- API con Node.js y SQLite, separada de la interfaz.

**Para ejecutarlo**, con Node.js 22.13 o superior:

```bash
node server.js
```

Abre [http://localhost:3000](http://localhost:3000).

Las cinco pruebas automatizadas han pasado. La compra es simulada, sin pagos reales. La revisión visual en Chrome quedó pendiente por restricciones del entorno.

El archivo `README.md` incluye la documentación y recomendaciones para escalar la aplicación.
