# Miga · Carrito de la compra

Usa Node.js 22.13 o superior con el módulo integrado node:sqlite. No hay que instalar dependencias. En algunas versiones Node muestra un aviso experimental de SQLite.

```sh
node server.js
```

Abre [la tienda local](http://127.0.0.1:3000). Cada sesión nueva empieza con tres artículos de ejemplo. Para empezar sin artículos usa `DEMO=0 node server.js` y una nueva sesión de navegador. Cambiar DEMO conserva los carritos existentes.

```sh
node --test test/*.test.js
```

## Funcionamiento

- La cookie HttpOnly identifica un carrito anónimo durante 30 días. Los favoritos se guardan en localStorage.
- Los precios están en céntimos de euro. El envío cuesta 3,90 € y es gratuito a partir de 50 €. El máximo por producto es de 99 unidades o el stock disponible.
- La compra de prueba guarda un pedido en SQLite y descuenta existencias sin procesar pagos. Cerrar el navegador conserva los datos. Para pruebas desechables usa `DB_FILE=:memory: node server.js`.
- PORT cambia el puerto. DB_FILE selecciona el archivo de datos, por defecto miga.sqlite. SECURE_COOKIE=1 activa cookies exclusivas para HTTPS.

## API y concurrencia

GET /api/cart devuelve el catálogo, las líneas, la versión y los importes. POST /api/cart requiere la misma cookie y Content-Type application/json. Las operaciones aceptan la versión de la última respuesta. Ejemplos de peticiones sucesivas para una sesión nueva:

```json
{"action":"set","product":"coffee","qty":2,"version":0}
```

```json
{"action":"clear","version":1}
```

Una cantidad cero elimina la línea. Para confirmar un pedido usa la acción checkout con version y total en céntimos. El servidor recalcula el total. Un conflicto devuelve HTTP 409 y el cliente actualiza el carrito. Una versión ya consumida impide confirmar dos veces el mismo pedido.

## Alcance

La interfaz, el transporte HTTP y la persistencia se separan en public/, server.js y store.js. Los cambios de cantidad consultan las líneas por carrito y devuelven únicamente el carrito actualizado. La carga inicial y el pedido confirmado incluyen el catálogo completo. Las transacciones serializan las escrituras y revierten todos los descuentos de stock si falla una línea.

Esta versión se ejecuta en una máquina. SQLite en modo WAL admite lecturas concurrentes y un escritor a la vez. Para grandes catálogos conviene paginar y buscar en el servidor. Para varias máquinas con alta concurrencia de escritura, sustituye openStore por un adaptador transaccional compartido, por ejemplo PostgreSQL, y adapta las llamadas HTTP a operaciones asíncronas. Antes de exponer la tienda a Internet se necesitan controles de tráfico, caducidad de datos de sesiones, HTTPS y un proceso de pago real.
