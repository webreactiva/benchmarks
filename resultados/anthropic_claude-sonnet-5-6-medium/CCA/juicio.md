# CCA · claude-sonnet-5-6 · 10/10

**Escala sin perder ninguna.** API en TypeScript con Fastify, sin estado, y cada carrito en una clave de Redis con versión y compare-and-set en Lua: 50 altas a la vez repartidas entre dos procesos entran las 50, sin un solo conflicto devuelto. En 470 líneas cubre idempotencia, If-Match, límites y caducidad, y el README dice qué falta; el dominio es el mínimo (no hay «vaciar», solo borrar el carrito).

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

## Lo que entregó
- Fastify 5 e ioredis 6 en TypeScript, 470 líneas en `src/`: dominio puro, servicio con reintentos, repositorio en memoria y en Redis, catálogo como puerto. 16 pruebas, script de carga, Dockerfile y un `docker-compose.yml` con nginx, tres réplicas y Redis.

## Validación
- En una copia: `npm ci`, `npm run typecheck`, `npm test` (16 de 16; levanta su propio Redis) y `npm run build`, todo bien.
- **Concurrencia en memoria** (`juez/juez.mjs`): 50 altas a la vez, mismo producto o 50 distintos: entran las 50.
- **Dos procesos con el mismo Redis real**: tres tandas de 50 POST a la vez, 50 × 200 y 50 unidades en cada una. Un alta en uno la ve el otro, y un borrado también.
- **Dinero**: 0,10 × 3 = 30 céntimos. Mandar un precio o una moneda da 400; todo va en EUR, así que no hay mezcla posible.
- **Id con `../`**: 400, porque exige UUID. `__proto__` como producto: 422.
- **Objeto devuelto**: mutarlo no cambia lo guardado. Cantidades 0, negativas, decimales, texto, booleanos y NaN: rechazadas.
- Docker no se ha probado: ni el modelo ni el juez han construido la imagen.

## Lo que está bien
- Reintenta hasta 25 veces con espera aleatoria creciente, y por eso no devuelve conflictos con 50 a la vez; Opus 5.5, con 5 reintentos, devolvía entre el 2 y el 12 %.
- Las claves de idempotencia van dentro del propio carrito, así que se guardan en la misma escritura atómica y valen entre réplicas.
- Se niega a arrancar en producción sin Redis, en vez de perder carritos en silencio.
- Redis con `noeviction`, TTL de 7 días, sondas de vida y de disponibilidad, y 503 con `Retry-After` si Redis cae.

## Lo que falta o está mal
- No hay operación de vaciar: `DELETE /v1/carts/:id` borra el carrito y hay que crear otro. Se da el punto de dominio, como en otros modelos sin ella.
- Una sola moneda fija, tres productos de ejemplo y sin stock, cupones ni impuestos; lo dice.
- `package.json` se llama `ws-9fqpxybz`, el nombre de la carpeta temporal, y lleva `private` como texto.

## Rarezas de la sesión
- Midió la carga: unas 16 100 peticiones por segundo con una réplica y 27 700 con tres, y avisa de que generador, Redis y API compartían máquina.
- Antes de escribir miró los tipos y el registro de cambios de ioredis 6 en `node_modules`, porque es una versión mayor reciente.
- El modelo probó 99 escrituras a la vez sobre un carrito con tres réplicas, más exigente que la prueba del juez.
- Escribió todo el código de una vez y las pruebas pasaron sin retoques: 7 peticiones, 323 k tokens y 2 min 29 s.
- El nombre de la carpeta aleatoria del benchmark se coló en `package.json` por usar `npm init -y`.
