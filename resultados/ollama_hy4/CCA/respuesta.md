Voy a revisar primero el contenido de la carpeta de trabajo y después decidir la arquitectura.

---

La carpeta está vacía. Voy a comprobar qué runtimes hay disponibles para elegir el stack adecuado.

---

La carpeta está vacía y hay Node 22, Redis y Postgres disponibles. Voy a construir un servicio de carrito en TypeScript con arquitectura hexagonal (puertos/adaptadores), almacenamiento atómico en Redis con CAS, idempotencia, fusión de carritos y precios calculados en servidor. Empiezo por las dependencias mientras escribo el código.

---

Ahora la capa de aplicación: casos de uso con bucle CAS, idempotencia, fusión atómica y publicación de eventos.

---

Voy a comprobar que todo compila antes de escribir los tests.

---

Antes de los tests, mejoro la idempotencia concurrente: si una petición idéntica está en curso, el servicio espera y reintenta en lugar de devolver 409.

---

Voy a ejecutar la suite de tests.

---

Varios tests han detectado detalles reales. Voy a corregirlos: la fusión debe ser idempotente aunque el carrito invitado ya no exista, la respuesta HTTP de fusión debe tener la misma forma que un carrito, y los tests de estrés necesitan un producto sin límite bajo.

---

</tool_calls:opensource>

---

Los 32 tests en memoria pasan. Ahora arranco Redis para validar los scripts Lua y el modo multi-réplica real.

---

Los 38 tests pasan (incluidos los de Redis real). Ahora añado el empaquetado, la documentación y verifico el build compilado.

---

El fallo es del script de humo (envía `Content-Type: application/json` sin cuerpo), no del servicio. Lo corrijo.

---

El build compilado funciona end-to-end con Redis. Ahora la documentación de arquitectura y el despliegue.

---

He implementado el carrito en la carpeta actual (`/var/tmp/bench/ws-e3bjDWmi`).

## Qué hay

Un servicio HTTP en TypeScript (Node 22, Fastify, zod, Redis opcional) con **arquitectura hexagonal**: dominio puro → casos de uso → puertos → adaptadores. La infraestructura se sustituye sin tocar una línea de reglas de negocio.

**Escalabilidad y corrección:**
- **Procesos sin estado**: el carrito y su dueño viven en el almacén compartido; tokens HMAC autoverificables, sin sesiones ni *sticky sessions*. ID determinista por usuario.
- **Escrituras concurrentes**: `compareAndSwap` con versión optimista. En Redis es un **script Lua atómico** (lee + comprueba versión + escribe); ante conflicto se reintenta con backoff con jitter. Sin locks distribuidos ni actualizaciones perdidas.
- **Fusión invitado → usuario**: doble CAS atómico (actualiza destino y borra origen), idempotente.
- **Idempotencia** con `Idempotency-Key`: reintentos devuelven la misma respuesta; peticiones idénticas concurrentes esperan y reproducen el resultado.
- **Precios siempre en servidor**: el carrito sólo guarda SKU + cantidad, importes en céntimos enteros, IVA por producto, descuento imputado por línea sin perder céntimos, detección de cambios de precio.
- TTL deslizante, límites de abuso, rate limiting distribuido, caché de catálogo con *single-flight*, eventos de dominio a Redis Streams, apagado elegante.

## Verificación

```
npm run typecheck:all   ✅  TypeScript estricto (src + tests)
npm run build           ✅  compila a dist/
npm test                ✅  38/38 (incluye Lua real contra Redis 7)
npm run smoke           ✅  flujo completo en modo memoria y modo Redis
docker compose config   ✅
```

También probé el binario compilado en ambos modos con peticiones HTTP reales (crear → añadir → idempotencia → cupón → fusión → checkout).

## Cómo usarlo

```bash
npm install
npm test
npm run build && npm start          # modo memoria, http://localhost:3000
# o: docker compose up --build       # 3 réplicas + Redis + nginx
STORE=redis npm run dev              # modo multi-réplica
BASE=http://localhost:3000 npm run smoke
```

## Ficheros clave

- `README.md` — arquitectura, decisiones de escalado, API completa, configuración y pendientes para producción (outbox transaccional, auth real, sharding).
- `src/domain/` — reglas puras (`cart.ts`, `pricing.ts`, `money.ts`).
- `src/application/cart-service.ts` — bucle CAS, idempotencia, fusión, eventos.
- `src/adapters/redis.ts` — scripts Lua, Streams, rate limiter distribuido.
- `src/adapters/memory.ts` — mismo contrato para tests/desarrollo.
- `src/http/server.ts` — rutas y mapeo de errores.
- `docker-compose.yml` + `deploy/nginx.conf` — 3 réplicas sin estado detrás de balanceador.

Nota: dejé `redis-server` corriendo en el puerto 6379 para que `npm test` ejecute los 6 tests de Redis; si no está disponible, esos tests se omiten automáticamente.
