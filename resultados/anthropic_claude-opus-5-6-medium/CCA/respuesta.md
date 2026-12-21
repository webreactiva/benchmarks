Miro primero qué hay en la carpeta y qué herramientas están disponibles.

---

Todo pasa, y dos instancias rinden casi el doble que una. Escribo el README y limpio los servicios temporales que arranqué.

---

He implementado el carrito como una API HTTP que funciona con varias réplicas. Los 13 tests de integración pasan contra Redis y Postgres reales, tanto con un solo Redis como con un Redis Cluster de 3 nodos.

**No he podido probar el despliegue con Docker**, porque aquí no hay un daemon en marcha. Solo he validado la sintaxis de `compose.yaml`; la imagen y Nginx están sin ejecutar.

**Qué hace**
- Permite añadir, cambiar, quitar y vaciar productos, para invitados y para usuarios con sesión.
- Al iniciar sesión, fusiona el carrito de invitado con el del usuario. Si la fusión se corta a medias, repetirla la completa sin duplicar nada.
- Al finalizar la compra, crea el pedido y descuenta el stock. No duplica pedidos, no vende más de lo que hay y avisa si el total ha cambiado.

**Por qué escala**
- **API sin estado:** cualquier réplica atiende cualquier petición, así que basta con añadir réplicas.
- **Carritos en Redis:** cada uno se modifica de forma atómica y se pueden repartir entre nodos.
- **Postgres:** guarda el catálogo, el stock y los pedidos, con una caché de 5 segundos para las lecturas.

| Prueba de carga (todo en esta máquina de 4 núcleos) | Peticiones/s | p99 |
|---|---|---|
| 1 instancia | ~16.000 | 14 ms |
| 2 instancias a la vez | ~31.000 en total | 14–17 ms |

La carga fue de un 80 % de lecturas y un 20 % de escrituras del carrito, sin errores; no incluye la compra final.

**Para arrancarlo**
```bash
echo "JWT_SECRET=$(openssl rand -hex 32)" > .env
docker compose up --build   # http://localhost:8080
```

**Qué falta para producción**
- **Pagos:** los pedidos quedan en `pending_payment`, y los que no se pagan no caducan ni devuelven el stock.
- **Inicio de sesión:** la API valida tokens JWT, pero debe emitirlos tu sistema de usuarios. Para desarrollo hay un generador: `npm run token`.
- **Interfaz web:** he entendido «escalable» como un encargo de backend, así que no hay pantallas.

El `README.md` recoge los endpoints, las decisiones de diseño y el resto de limitaciones.
