Voy a ver qué hay en la carpeta y qué herramientas tengo disponibles.

---

Antes de escribir código reviso la API de ioredis 6, porque es una versión mayor reciente. También fijo los tipos de Node a la 22, que es la versión instalada.

---

He creado en la carpeta actual un carrito de la compra como API en TypeScript (Fastify) con Redis. El typecheck pasa y las 16 pruebas también, contra memoria y contra un Redis real.

**Cómo escala**
- La API no guarda estado, así que puedes añadir réplicas detrás de un balanceador.
- Las escrituras simultáneas sobre un mismo carrito no se pisan, porque cada carrito lleva un número de versión.
- Reintentar una operación con la misma `Idempotency-Key` no duplica productos.
- Los precios los pone el servidor, nunca el cliente.

**Medido en esta máquina (4 núcleos)**

Carga de 10 s con 80 % lecturas y 20 % escrituras sobre 1.000 carritos:

| Réplicas | Peticiones/s | Latencia p99 | Errores |
|---|---|---|---|
| 1 | ~16.100 | 14 ms | 0 |
| 3 | ~27.700 | 11–12 ms | 0 |

El generador de carga, Redis (sin AOF) y la API compartían máquina, así que sirve para comparar, no como capacidad de producción. Además, con 99 escrituras simultáneas sobre un solo carrito repartidas entre 3 réplicas, se guardaron las 99 unidades.

**Para probarlo**
```bash
npm ci
npm run dev                  # en memoria, puerto 3000
docker compose up --build    # nginx + 3 réplicas + Redis, puerto 8080
```

**Lo que no he podido verificar:** Docker no está en marcha aquí. `docker compose config` valida el fichero, pero no he construido la imagen ni arrancado nginx.

**Antes de usarlo en producción**
- **Sin autenticación:** quien conozca el identificador de un carrito puede modificarlo.
- **Catálogo de ejemplo:** tiene tres productos y hay que conectarlo al tuyo.
- **Un solo Redis:** si cae, se para el servicio. Conviene uno gestionado con réplica.
- **Fuera de alcance:** stock, pago, cupones e impuestos.

Como no indicaste lenguaje ni requisitos, elegí yo este diseño y asumí precios en euros. Si tu entorno usa otro lenguaje o base de datos, o necesitas una interfaz web, dímelo y lo adapto. El `README.md` explica la API y las decisiones de diseño.
