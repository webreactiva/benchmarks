# Nexo — Carrito de la compra escalable

Implementación frontend en **React + TypeScript** con una arquitectura por funcionalidades. El dominio del carrito no depende de React ni del navegador, por lo que puede probarse, reutilizarse o conectarse a un backend sin reescribir sus reglas.

## Puesta en marcha

```bash
npm install
npm run dev
```

La aplicación queda disponible en la URL que indique Vite (normalmente `http://localhost:5173`).

## Comandos

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Comprobación TypeScript y build de producción |
| `npm run preview` | Previsualiza el build |
| `npm test` | Ejecuta las pruebas del dominio |
| `npm run test:watch` | Ejecuta las pruebas en modo interactivo |

## Funcionalidades

- Catálogo responsive de productos.
- Añadir, incrementar, reducir y eliminar unidades.
- Límite de cantidad según stock.
- Cálculo de subtotal, envío y total usando **céntimos**, evitando errores de coma flotante.
- Envío gratuito a partir de 80 € y progreso visible hasta alcanzarlo.
- Persistencia en `localStorage` con formato versionado y validación de datos.
- Reconciliación de precio, nombre y stock con el catálogo al recuperar el carrito.
- Sincronización del carrito entre pestañas.
- Interfaz accesible por teclado, cierre con `Escape` y diseño adaptable.
- Pruebas unitarias de las reglas de negocio.

## Arquitectura

```text
src/
├── app/                       # Composición de la aplicación
├── features/
│   ├── catalog/
│   │   ├── components/        # Presentación del catálogo
│   │   ├── data/              # Fuente de productos reemplazable por una API
│   │   └── model/             # Contratos del catálogo
│   └── cart/
│       ├── application/       # Provider, estado y API para la UI
│       ├── components/        # Drawer y presentación del carrito
│       ├── domain/            # Reducer, selectores y reglas puras
│       └── infrastructure/    # Persistencia y validación
└── shared/                    # Utilidades y componentes reutilizables
```

### Decisiones para escalar

1. **Dominio aislado:** `cart.ts` contiene transiciones puras y no conoce React, HTTP ni `localStorage`.
2. **Estado normalizado:** las líneas se indexan por `productId`, evitando búsquedas repetidas y facilitando actualizaciones.
3. **Selectores derivados:** los totales no se almacenan, por lo que no pueden quedar desincronizados.
4. **Infraestructura intercambiable:** `cartStorage.ts` puede sustituirse por una API remota sin alterar los componentes.
5. **Dinero en enteros:** todos los importes se guardan y calculan en céntimos.
6. **Persistencia defensiva:** los datos dañados o de una versión desconocida no rompen la aplicación.

## Próximos pasos naturales

- Sustituir `data/products.ts` por un cliente HTTP y caché de servidor.
- Añadir autenticación y asociar el carrito a una cuenta.
- Mover el cálculo definitivo de precios, stock y promociones al backend.
- Implementar checkout e idempotencia de pedidos.
- Incorporar pruebas de integración para el provider y pruebas E2E para el flujo de compra.

> El botón de finalización es una demo visual: no procesa pagos ni crea pedidos reales.
