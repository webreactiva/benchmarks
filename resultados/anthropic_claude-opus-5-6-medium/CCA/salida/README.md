# Carrito de la compra escalable

API HTTP de carrito: invitados y usuarios, fusión al iniciar sesión y checkout con control de stock.
TypeScript sobre Node ≥ 22.18 (sin paso de compilación), Fastify, Redis y PostgreSQL.

```
cliente → balanceador → API × N (sin estado) ─┬→ Redis / Redis Cluster   carritos
                                              └→ PostgreSQL              catálogo, stock, pedidos
```

## Arrancar

```bash
echo "JWT_SECRET=$(openssl rand -hex 32)" > .env
docker compose up --build        # 3 réplicas tras Nginx en http://localhost:8080
```

Sin Docker, con Redis y Postgres propios: copia `.env.example` a `.env`, complétalo y ejecuta
`npm ci && npm run migrate -- --seed && npm run dev` (puerto 3000).

```bash
CART=$(curl -s -X POST localhost:8080/v1/carts | sed 's/.*:"\(.*\)".*/\1/')
curl localhost:8080/v1/cart/items -H "X-Cart-Id: $CART" --json '{"sku":"TAZA-01","quantity":2}'
npm run token -- ana             # token de usuario para desarrollo
```

## API

Identidad: `Authorization: Bearer <JWT HS256 con sub y exp>` para usuarios, o `X-Cart-Id` para invitados.

| Método y ruta | Qué hace |
|---|---|
| `POST /v1/carts` | Genera un `cartId` de invitado |
| `GET /v1/cart` | Carrito con precios y disponibilidad actuales |
| `POST /v1/cart/items` `{sku, quantity}` | Suma unidades |
| `PUT /v1/cart/items/:sku` `{quantity}` | Fija la cantidad (idempotente) |
| `DELETE /v1/cart/items/:sku` | Quita un producto |
| `DELETE /v1/cart` | Vacía el carrito |
| `POST /v1/cart/merge` | Fusiona el invitado con el usuario (ambas cabeceras) |
| `POST /v1/cart/checkout` `{expectedTotalCents}` | Crea el pedido. Requiere usuario y cabecera `Idempotency-Key` |
| `GET /healthz`, `GET /readyz` | Proceso vivo / dependencias accesibles |

Errores: `{ error, message, details? }`. Importes en céntimos de euro.
Límites: 99 unidades por producto y 100 productos distintos (`src/config.ts`).

## Decisiones

- **API sin estado.** Cualquier réplica atiende cualquier petición; se escala añadiendo réplicas.
- **Un carrito = una clave de Redis.** Los cambios son scripts Lua atómicos, sin bloqueos ni
  sumas perdidas. Las claves usan hash tags, así que se reparten en Redis Cluster
  (`REDIS_CLUSTER_NODES`). Caducan solas: 7 días los de invitado y 90 los de usuario.
- **El precio nunca viene del cliente ni se guarda en el carrito.** Al leer sale de una caché de 5 s por
  réplica; el checkout usa siempre Postgres. Si el total no es el que vio el usuario, responde `409 total_changed`.
- **Checkout sin duplicados.** Hay unicidad por `Idempotency-Key` y por revisión del carrito, y el stock se
  descuenta en la misma transacción. Del carrito se resta lo comprado, así que se conserva lo añadido entretanto.
- **Fusión reintentable.** Si se corta a medias, repetir la llamada la completa sin perder ni duplicar.

## Limitaciones conocidas

- `POST /v1/cart/items` suma: si se pierde la respuesta y se reintenta, puede sumar dos veces. Para reintentos, usa `PUT`.
- Los pedidos quedan en `pending_payment`: no hay pago, ni caducidad del pedido, ni devolución de stock.
- Si Redis cae justo tras confirmar un pedido, el carrito no se vacía hasta que se repite el checkout.
- El stock de un producto es una sola fila: en una venta relámpago, sus checkouts se procesan en serie.
- El límite de peticiones por cliente y TLS corresponden al balanceador o gateway.
- La réplica de Redis es asíncrona: un failover puede perder los últimos cambios de algún carrito (no los pedidos).

## Pruebas

```bash
npm run typecheck
DATABASE_URL=... REDIS_URL=... npm test   # Redis y Postgres reales, con migrate aplicado
npm run bench -- http://localhost:3000    # carga: 80 % lecturas, 20 % escrituras, 10 s
```
