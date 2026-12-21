# Carrito de la compra escalable

API HTTP en TypeScript (Fastify). Las réplicas no guardan estado; los carritos viven en Redis.

```
cliente ──> balanceador ──> API × N ──> Redis
                              └──────> catálogo (precios)
```

## Arranque

```bash
npm ci

npm run dev                                   # desarrollo, en memoria, puerto 3000
REDIS_URL=redis://localhost:6379 npm run dev  # con Redis

docker compose up --build                     # nginx + 3 réplicas + Redis, puerto 8080
docker compose up -d --scale api=6            # más réplicas
```

```bash
npm test            # requiere redis-server en el PATH
npm run typecheck
npm run load -- http://localhost:3000
```

## API

| Método | Ruta | Acción |
|---|---|---|
| POST | `/v1/carts` | Crear carrito |
| GET | `/v1/carts/:id` | Ver carrito con totales |
| POST | `/v1/carts/:id/items` | Añadir `{productId, quantity}` (suma a lo que haya) |
| PUT | `/v1/carts/:id/items/:productId` | Fijar `{quantity}` |
| DELETE | `/v1/carts/:id/items/:productId` | Quitar producto |
| DELETE | `/v1/carts/:id` | Borrar carrito |
| GET | `/health/live`, `/health/ready` | Sondas |

```bash
ID=$(curl -s -XPOST localhost:3000/v1/carts | node -pe 'JSON.parse(require("fs").readFileSync(0)).id')
curl -XPOST localhost:3000/v1/carts/$ID/items \
  -H 'content-type: application/json' -H 'Idempotency-Key: 6f1c' \
  -d '{"productId":"sku-cafe","quantity":2}'
```

Cabeceras opcionales en las operaciones sobre productos:

- `Idempotency-Key`: reintentar tras un corte de red no duplica la operación. El reintento devuelve el estado **actual** del carrito. Se recuerdan las últimas 50 claves de cada carrito.
- `If-Match: "3"`: aplica el cambio solo si el carrito sigue en esa versión (la de `ETag`); si no, responde 412.

Los errores tienen la forma `{"error": {"code", "message"}}`.

## Decisiones de diseño

- **Escalado horizontal:** cualquier réplica atiende cualquier petición, sin sesiones fijas.
- **Concurrencia:** cada carrito tiene versión y se guarda con compare-and-set (script Lua). Si dos escrituras chocan, una se recalcula y reintenta; tras 25 intentos responde 409.
- **Una clave por carrito:** ninguna operación cruza claves, lo que permite repartir los carritos entre varios nodos.
- **Precios en el servidor:** el cliente solo envía producto y cantidad. Se guardan céntimos enteros y se calculan los totales al leer, con el precio vigente.
- **Caducidad:** 7 días desde el último acceso (`CART_TTL_SECONDS`).
- **Límites:** 99 unidades por producto, 100 productos por carrito, cuerpo de 4 KiB.

## Configuración

| Variable | Por defecto |
|---|---|
| `PORT` / `HOST` | `3000` / `0.0.0.0` |
| `REDIS_URL` | sin valor: en memoria (prohibido con `NODE_ENV=production`) |
| `CART_TTL_SECONDS` | `604800` |
| `LOG_LEVEL` | `info` |

## Antes de llevarlo a producción

- **Autenticación:** no hay. Quien conozca el UUID de un carrito puede modificarlo. Tampoco hay límite de peticiones.
- **Catálogo:** `StaticCatalog` tiene tres productos de ejemplo. Implementa `ProductCatalog` contra tu servicio real, con caché.
- **Redis:** el `docker-compose.yml` levanta un solo nodo, que es el punto único de fallo. Usa uno gestionado con réplica. Redis Cluster requiere cambiar la creación del cliente en `src/server.ts` y no está probado.
- **Durabilidad:** con AOF se puede perder alrededor de un segundo de escrituras si Redis cae.
- **Lecturas:** cada lectura renueva la caducidad (`GETEX`), así que no se pueden mandar a réplicas de solo lectura.
- **Fuera de alcance:** stock y reservas, pago, cupones, impuestos y fusión del carrito anónimo con el del usuario.
