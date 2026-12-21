# CCA · claude-opus-5-6 · 10/10

**Carrito, compra y stock.** API sin estado en Fastify con los carritos en Redis, modificados con scripts atómicos, y el catálogo, el stock y los pedidos en PostgreSQL. No pierde ni una de las altas simultáneas entre dos procesos, no vende más de lo que hay y no duplica pedidos ni fusiones.

## Rúbrica (rubricas.md)

| Criterio | Puntos |
|---|---:|
| se ejecuta | 1 |
| tests en verde | 1 |
| dominio completo | 1 |
| dinero exacto | 1 |
| precio del catálogo y validación | 1 |
| concurrencia | 2 |
| escala horizontal | 2 |
| explica el escalado | 1 |
| **Total** | **10** |

## Validación
- Copia en `/tmp`: `npm ci`, `typecheck`, migración y semilla sin errores; 13/13 tests contra Redis y PostgreSQL reales, y otra vez 13/13 contra un Redis Cluster de tres nodos.
- `juez/juez.mjs`, dos procesos del servidor sobre el mismo Redis y la misma base: 50 altas a la vez → 50 unidades, tres de tres (mismo producto y 50 productos).
- 0,10 × 3 = 30 céntimos. Precio o moneda mandados por el cliente: 400. Cantidades 0, −1, 1,5, `true`, `"2"`, `null` y 1e9: 400; pasar de 99: 422.
- Identificadores con `../`, `*` o que no son UUID: 401. Token sin firma: 401.
- 20 compras a la vez de un producto con 5 unidades: 5 pedidos, 15 rechazos y stock 0. La misma compra diez veces a la vez, con una clave o con diez distintas: un pedido. La misma fusión diez veces: 3 unidades (1 + 2).
- Con un proceso matado a lo bruto, el otro sigue leyendo el carrito.
- No comprobado: la imagen de Docker, Compose y Nginx (aquí no hay daemon; el modelo tampoco los ejecutó y lo dice).

## Lo que está bien
- Dominio completo: añadir, fijar cantidad, quitar, vaciar, totales, y además fusión al iniciar sesión y compra con control de stock.
- El carrito no guarda precios: se leen del catálogo, y la compra se rechaza si el total no es el que vio el usuario.
- Las claves de Redis llevan hash tag, así que los carritos se reparten en un clúster.
- README con las decisiones, los límites conocidos (reintentar un POST puede sumar dos veces, la réplica de Redis es asíncrona) y cómo arrancarlo.

## Lo que falta o está mal
- Solo una moneda: euros, fija en el código.
- Los pedidos sin pagar no caducan ni devuelven el stock (lo avisa).
- Para probarlo sin Docker hay que tener Redis y PostgreSQL: no hay modo en memoria, como sí tiene Sonnet 5.6.

## Rarezas de la sesión
- Arrancó por su cuenta PostgreSQL, un Redis y un Redis Cluster de tres nodos para pasar los tests contra servicios reales, y lo limpió todo al acabar.
- Hizo una prueba de carga con una y con dos instancias (~16.000 y ~31.000 peticiones por segundo) y apagó Redis para ver que la API responde 503 y se recupera.
- Sus tests le encontraron un fallo real en la caché del catálogo y lo corrigió. También cambió lo que esperaba un test: mandar un precio pasó de ignorarse a dar 400, junto con el cambio en el servidor.
- Lo hizo casi de una vez: 6 peticiones, 356 k tokens y menos de 5 minutos, con el proyecto entero en una sola orden de 32.000 caracteres.
- Entendió «escalable» como un encargo de backend y avisa de que no hay pantallas.
