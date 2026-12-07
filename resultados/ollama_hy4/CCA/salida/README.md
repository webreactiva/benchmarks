# Carrito de la compra escalable

Servicio HTTP de carrito preparado para **escalar horizontalmente**: los procesos no
guardan estado, todas las escrituras son atómicas mediante *compare-and-swap* (CAS),
los precios se calculan siempre en servidor y la infraestructura se puede cambiar sin
tocar la lógica de negocio.

- TypeScript estricto (Node >= 22), Fastify, Redis (opcional), zod.
- Arquitectura hexagonal: dominio puro → aplicación (casos de uso) → puertos → adaptadores.
- 38 tests (dominio, precios, idempotencia, concurrencia, HTTP y Redis real con Lua).
- Sin dependencias externas para arrancar: el modo `memory` funciona tal cual.

---

## Inicio rápido

```bash
npm install
npm test                 # 38 tests (los de Redis se omiten si no hay Redis)
npm run build && npm start   # http://localhost:3000, modo memoria
```

Con Docker (API + Redis, varias réplicas detrás de un balanceador):

```bash
docker compose up --build
# API en http://localhost:3000
```

Con Redis local:

```bash
redis-server --daemonize yes
STORE=redis REDIS_URL=redis://127.0.0.1:6379 npm run dev
BASE=http://127.0.0.1:3000 npm run smoke
```

`npm run smoke` ejecuta un recorrido completo (crear → añadir → idempotencia →
cupón → fusión → checkout) contra el servidor en marcha.

---

## Arquitectura

```mermaid
flowchart TB
    subgraph Clientes
      WEB[Web / Móvil / Otros servicios]
    end
    WEB --> LB[Balanceador]
    LB --> P1[Pod API 1 - sin estado]
    LB --> P2[Pod API 2 - sin estado]
    LB --> P3[Pod API N - sin estado]
    P1 & P2 & P3 --> CAT[(Catálogo + caché single-flight)]
    P1 & P2 & P3 --> STORE[(Redis: estado del carrito + CAS Lua + TTL + idempotencia)]
    P1 & P2 & P3 --> BUS[(Redis Stream: eventos de dominio)]
    BUS --> C1[Analítica]
    BUS --> C2[Inventario / CRM]
```

| Capa | Responsabilidad | Archivos |
|---|---|---|
| **Dominio** | Reglas puras, sin I/O: líneas, límites, fusión, importes en céntimos, impuestos, descuentos, envío | `src/domain/*` |
| **Aplicación** | Casos de uso: bucle CAS, idempotencia, autorización, eventos, orquestación | `src/application/cart-service.ts` |
| **Puertos** | Contratos (`CartStore`, `Catalog`, `IdempotencyStore`, `EventPublisher`, …) | `src/ports.ts` |
| **Adaptadores** | Memoria, Redis/Lua, Redis Streams, catálogo con caché, tokens HMAC, rate limiting | `src/adapters/*` |
| **HTTP** | Validación con zod, rutas, mapeo de errores, autenticación | `src/http/*` |
| **Composición** | Inyección de dependencias según entorno | `src/container.ts`, `src/index.ts` |

El dominio **no importa** ni Fastify ni Redis ni zod. Cambiar de memoria a Redis,
o de Redis a otro motor, es implementar un puerto: cero cambios en las reglas de negocio.

---

## Decisiones de escalabilidad

### 1. Procesos sin estado (sin *sticky sessions*)
El carrito vive en el almacén compartido, no en la memoria del proceso. El dueño del
carrito (usuario o portador anónimo) está **dentro del propio estado**, así cualquier
réplica puede atender cualquier petición. Los tokens de usuario son HMAC firmados y
autoverificables: no hay tabla de sesiones que replicar.

Los carritos de usuario tienen un **ID determinista** (`u_<hash(userId)>`), lo que evita
un índice secundario y una consulta extra para encontrarlos.

### 2. Escrituras concurrentes sin bloqueos distribuidos
La primitiva es `compareAndSwap(cart, expectedVersion)`:

```
leer (versión V) → aplicar lógica pura → CAS atómico (V → V+1)
                                     ↘ conflicto → reintento con backoff + jitter
```

En Redis, el CAS es un **script Lua** que en una sola operación atómica del servidor
lee el estado, comprueba la versión y escribe. No hay *locks*, ni *sticky sessions*,
ni pérdida de actualizaciones cuando N réplicas escriben a la vez. El test
`25 altas simultáneas` y el test `dos réplicas concurrentes sobre Redis` lo verifican.

La fusión invitado → usuario necesita tocar dos carritos: `compareAndSwapPair` es otro
script Lua que **actualiza el destino y borra el origen atómicamente**, comprobando las
dos versiones. Es idempotente: repetir la fusión cuando el origen ya no existe devuelve
el estado actual sin volver a sumar líneas.

> **Redis Cluster:** los scripts de una sola clave usan un *hash tag* por carrito
> (`...cart:{<id>}`), por lo que son compatibles. `compareAndSwapPair` toca dos claves
> y exige que estén en el mismo *slot*: con un prefijo de etiqueta compartida
> (p. ej. `app:{carts}:`) funciona en Cluster, o bien se despliega con **sharding por
> cliente** sobre N instancias Redis independientes (estrategia recomendada aquí, ver
> más abajo). El README no oculta este compromiso: es una decisión de despliegue, no
> un fallo de corrección.

### 3. Idempotencia de extremo a extremo
Cabecera `Idempotency-Key`. Un `SET NX` atómico (Lua en Redis) marca la petición
"en curso"; al terminar se cachea la respuesta. Reintentos por timeout o reenvío del
cliente devuelven **la misma respuesta** en lugar de añadir el producto dos veces.
Si dos peticiones idénticas llegan simultáneamente, la segunda espera y reproduce la
respuesta de la primera; usar la misma clave con otro payload se rechaza con `409`.

### 4. Los precios nunca vienen del cliente
El carrito sólo persiste `SKU + cantidad` (y un *snapshot* informativo del precio al
añadir). En cada lectura se resuelven los precios **por lote** desde el catálogo, con:

- caché *cache-aside* con TTL y caché negativa,
- **single-flight**: las peticiones simultáneas del mismo SKU comparten una sola llamada
  al origen (evita *cache stampede* al escalar),
- detección de cambios de precio y de productos retirados, con avisos explícitos.

Los importes son **enteros en unidades menores** (céntimos) con redondeo *half away
from zero* en aritmética entera. El descuento se imputa proporcionalmente por línea
(resto mayor, sin perder céntimos) **antes** de aplicar el IVA de cada producto.

### 5. Límites, caducidad y protección
- Límites configurables de líneas y cantidad por línea: acotan memoria y abuso.
- **TTL deslizante** con `PEXPIREAT`: los carritos abandonados se evaporan solos, sin
  trabajos de limpieza.
- *Rate limiting* con token bucket: en proceso para un pod, **distribuido en Redis**
  cuando hay varios, con cabecera `Retry-After`.
- Apagado elegante: deja de aceptar conexiones, espera las peticiones en curso y
  cierra Redis.

### 6. Integración desacoplada
Cada mutación publica un evento de dominio con `eventId` propio (`cart.item_added`,
`cart.merged`, …). En Redis se escriben en un **Stream** (`XADD MAXLEN ~`) para que
analítica, inventario o CRM consuman a su ritmo, con deduplicación por `eventId`.
La publicación es *best-effort*: si el bus falla, la operación del carrito no se pierde.
Para garantía transaccional estricta en producción se sustituye por un **transactional
outbox** en la misma base de datos del carrito (ver «Pendiente»).

### 7. Estrategia de escalado horizontal
1. **API:** añadir réplicas detrás del balanceador; no requiere coordinación.
2. **Almacén:** particionar por `cartId` (hash consistente) entre N primarios Redis;
   lecturas escaladas con réplicas. Alternativamente Redis Cluster, con la salvedad
   del apartado 2.
3. **Catálogo:** caché compartida + invalidación por SKU; el origen puede ser Postgres
   o un servicio de producto.
4. **Eventos:** consumidores en grupo de consumidores de Redis Streams, cada uno con su
   propio *offset*, idempotentes por `eventId`.

---

## Corrección: qué se garantiza

| Escenario | Resultado |
|---|---|
| Dos dispositivos añaden a la vez | Ambas altas se conservan (CAS + reintento) |
| Reintento de red con `Idempotency-Key` | Una sola alta, misma respuesta |
| Login con carrito de invitado | Fusión atómica, sin duplicar, origen borrado |
| Cliente envía un precio manipulado | Ignorado: el precio lo fija el catálogo |
| Producto baja de precio / se retira | Total recalculado + aviso en `warnings` |
| Carrito abandonado | Expira solo por TTL |
| Caída del bus de eventos | La operación del carrito sigue siendo correcta |

---

## API

Autenticación: `Authorization: Bearer <token>` (usuarios) o `X-Cart-Token: <secreto>`
(invitados). En desarrollo, `POST /v1/auth/dev-token {"userId":"..."}` emite un token.

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/v1/carts` | Crea carrito de invitado; devuelve `cartToken` (sólo una vez) |
| `GET` | `/v1/carts/me` | Carrito del usuario autenticado (lo crea si no existe) |
| `GET` | `/v1/carts/:cartId` | Carrito con líneas preciadas y totales |
| `POST` | `/v1/carts/:cartId/items` | Añade `{sku, quantity}` |
| `PUT` | `/v1/carts/:cartId/items/:sku` | Fija `{quantity}` (`0` elimina) |
| `DELETE` | `/v1/carts/:cartId/items/:sku` | Elimina una línea |
| `DELETE` | `/v1/carts/:cartId/items` | Vacía el carrito |
| `POST` | `/v1/carts/:cartId/coupon` | Aplica `{code}` |
| `DELETE` | `/v1/carts/:cartId/coupon` | Quita el cupón |
| `POST` | `/v1/carts/me/merge` | Fusiona `{guestCartId, guestToken}` en el carrito del usuario |
| `POST` | `/v1/carts/:cartId/checkout` | Resumen validado (`ready`, `blockers`) |
| `GET` | `/v1/products` | Catálogo de ejemplo |
| `GET` | `/healthz`, `/readyz` | Liveness / readiness (comprueba el almacén) |

Todas las mutaciones aceptan `Idempotency-Key`. Errores con forma estable:
`{"error":{"code":"...","message":"...","details":{...}}}`.

### Ejemplo

```bash
# 1. Carrito de invitado
CART=$(curl -s -X POST localhost:3000/v1/carts -H 'content-type: application/json' -d '{}')
ID=$(echo "$CART" | python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])')
TOKEN=$(echo "$CART" | python3 -c 'import json,sys; print(json.load(sys.stdin)["cartToken"])')

# 2. Añadir producto (idempotente)
curl -s -X POST "localhost:3000/v1/carts/$ID/items" \
  -H 'content-type: application/json' -H "x-cart-token: $TOKEN" \
  -H 'idempotency-key: pedido-0000001' \
  -d '{"sku":"SKU-TSHIRT-BLK","quantity":2}'

# 3. Ver totales (subtotal, descuento, IVA por producto, envío, total)
curl -s "localhost:3000/v1/carts/$ID" -H "x-cart-token: $TOKEN"
```

Respuesta de `GET` (resumen):

```json
{
  "id": "c_...", "ownerKind": "guest", "currency": "EUR",
  "items": [{
    "sku": "SKU-TSHIRT-BLK", "name": "Camiseta negra", "quantity": 2,
    "unitPriceMinor": 1990, "lineSubtotalMinor": 3980,
    "priceChanged": false, "available": true, "issue": null
  }],
  "totals": {
    "subtotalMinor": 3980, "discountMinor": 0, "taxMinor": 836,
    "shippingMinor": 495, "grandTotalMinor": 5311, "currency": "EUR"
  },
  "couponCode": null, "version": 2, "warnings": [], "expiresAt": 1767...
}
```

---

## Configuración

Todas vía variables de entorno (ver `.env.example`).

| Variable | Por defecto | Descripción |
|---|---|---|
| `STORE` | `memory` | `memory` (una réplica/tests) o `redis` (varias réplicas) |
| `REDIS_URL` | `redis://127.0.0.1:6379` | Conexión Redis |
| `REDIS_KEY_PREFIX` | `cart:` | Prefijo de claves (permite *hash tag* compartido) |
| `AUTH_SECRET` | valor de desarrollo | Secreto HMAC **obligatorio cambiar en producción** |
| `PORT` / `HOST` | `3000` / `0.0.0.0` | Escucha HTTP |
| `MAX_LINES` | `100` | Máximo de líneas distintas |
| `MAX_QUANTITY_PER_LINE` | `99` | Tope global por línea |
| `CART_TTL_MS` | 30 días | Caducidad deslizante |
| `FREE_SHIPPING_THRESHOLD_MINOR` | `5000` | Umbral de envío gratuito |
| `SHIPPING_FLAT_MINOR` | `495` | Tarifa plana |
| `MAX_CAS_RETRIES` | `8` | Reintentos ante conflicto de versión |
| `IDEMPOTENCY_TTL_MS` | 24 h | Retención de respuestas idempotentes |
| `RATE_LIMIT_CAPACITY` / `RATE_LIMIT_REFILL_PER_SEC` | `120` / `20` | Token bucket |
| `SHUTDOWN_TIMEOUT_MS` | `10000` | Tope del apagado elegante |

---

## Tests

```bash
npm test            # todos; los 6 tests de Redis se omiten si no hay Redis
redis-server --daemonize yes && npm test   # 38/38 con Lua real
npm run typecheck:all      # TypeScript estricto en src/ y test/
npm run build              # compila a dist/
```

Cobertura relevante: redondeo e imputación exacta de descuentos, límites del dominio,
precios de servidor frente a manipulación del cliente, idempotencia (incluidas
peticiones idénticas concurrentes), **25 escrituras CAS simultáneas**, dos réplicas
compartiendo almacén, fusiones concurrentes, errores HTTP, rate limiting, y los scripts
Lua contra Redis 7 (CAS, doble CAS, TTL, idempotencia, rate limiter y Streams).

---

## Estructura

```
src/
  domain/       money.ts types.ts errors.ts cart.ts pricing.ts   ← puro, sin I/O
  ports.ts      contratos de infraestructura
  application/  cart-service.ts   ← casos de uso
  adapters/     memory.ts redis.ts catalog.ts tokens.ts util.ts
  http/         server.ts schemas.ts
  config.ts container.ts index.ts
test/           money, domain, pricing, service, concurrency, http, redis
scripts/        smoke.py / smoke.sh
Dockerfile  docker-compose.yml  .env.example
```

---

## Pendiente para producción (fuera del alcance de esta implementación)

- **Transactional outbox** en Postgres para exactly-once entre estado y eventos
  (hoy: at-least-once con deduplicación por `eventId` en consumidores).
- Autenticación real (OIDC/JWT con rotación de claves) en lugar del token HMAC de demo.
- Catálogo y cupones desde base de datos/servicio de producto, con invalidación por
  eventos en lugar de sólo TTL.
- Reserva de inventario y orquestación de pago/checkout (aquí sólo se valida el carrito).
- Métricas Prometheus, trazas distribuidas y alertas sobre conflictos CAS / latencia Lua.
- Migración a `bigint`/decimal si se prevén importes por encima de `MAX_SAFE_INTEGER`
  (el cambio queda confinado a `domain/money.ts`).
- Sharding con hash consistente y rebalanceo (o Redis Cluster con la salvedad indicada).
