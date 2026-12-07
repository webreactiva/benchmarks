# CCA · ollama/hy4 · 10/10

**Servicio completo y probado**

## Validación

En una copia: `npm ci`, typecheck de `src` y de los tests y build sin errores; `npm test`, 38 de 38 (seis con los scripts Lua contra un Redis real); su smoke pasa contra el binario. Script del juez (`juez/juez.mjs`, resultado en `juez/juez.json`) con dos instancias `STORE=redis` sobre el mismo Redis: 50 altas a la vez repartidas entre las dos dan 35 aceptadas y 35 unidades guardadas (las otras 15 las rechaza el máximo de cada producto), leídas desde la otra instancia. Un carrito en USD rechaza un producto en EUR. Un `price` en la petición, cantidades −1, 1,5 o mil millones y el sku `../fuera` dan 400; un carrito con otro token, 403.

Rúbrica: se ejecuta 1, tests 1, dominio 1, dinero 1, precio y validación 1, concurrencia 2, escala 2, explica 1 = 10.

## Lo que está bien

- Procesos sin estado detrás de nginx, con Redis como almacenamiento compartido.
- Concurrencia sin bloqueos: versión optimista con un script Lua atómico y reintentos con espera aleatoria; funciona con dos instancias.
- Dinero en céntimos enteros, una moneda por carrito, IVA por producto y descuentos repartidos sin perder céntimos.
- El carrito guarda solo sku y cantidad; el precio sale siempre del catálogo. Validación estricta con zod y máximos por producto y por carrito.
- Idempotencia con `Idempotency-Key`, fusión de carrito invitado en el de usuario, TTL, límites de peticiones y apagado ordenado.
- README con siete decisiones de escalado, qué se garantiza y qué falta para producción.

## Lo que falta o está mal

- Nada importante en lo probado. `docker compose` no se probó en este contenedor.

## Rarezas de la sesión

- Arrancó un `redis-server` dentro de su carpeta para probar los scripts Lua de verdad, y lo dice en la respuesta.
- Además de los tests, escribió un smoke test y probó el binario en modo memoria y en modo Redis con peticiones HTTP reales.
- 122 peticiones y 8,8 M de tokens (8,6 M de caché) en 13 minutos.
