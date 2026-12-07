Voy a revisar la carpeta y, sobre una base limpia, crearé un carrito escalable con separación por módulos, persistencia local y pruebas.

---

La carpeta está vacía. Usaré React + TypeScript con una arquitectura por funcionalidades: dominio del carrito, casos de uso, persistencia y UI desacoplados, para que pueda crecer sin reescribir la lógica.

---

Voy a implementar catálogo, alta/baja y modificación de cantidades, control de stock, totales en céntimos, envío gratis a partir de 80 €, persistencia versionada en `localStorage` y pruebas del dominio.

---

La lógica del carrito ya está separada de React: las acciones son puras y la persistencia valida los datos antes de recuperarlos. Ahora conecto la interfaz y los estados de stock.

---

La interfaz está completa. Voy a instalar dependencias y validar la compilación y las pruebas; después revisaré el resultado para dejar solo lo necesario.

---

La compilación y las 10 pruebas pasan. He detectado vulnerabilidades en las versiones de desarrollo iniciales de Vite/Vitest, así que actualizaré esas herramientas antes de cerrar.

---

Añado una última mejora de robustez: al recuperar el carrito, sus líneas se reconcilian con el catálogo actual para no conservar precios o stock obsoletos.

---

Implementado y guardado en la carpeta actual con **React + TypeScript**.

### Incluye

- Añadir, incrementar, reducir y eliminar productos.
- Control de stock y reconciliación con el catálogo actual.
- Totales calculados en céntimos y envío gratis desde 80 €.
- Persistencia versionada en `localStorage` y sincronización entre pestañas.
- Interfaz responsive y accesible.
- Arquitectura separada en `domain`, `application`, `infrastructure` y componentes.
- **13 pruebas unitarias**, build de producción correcto y 0 vulnerabilidades.

Archivos principales:

- `src/features/cart/domain/cart.ts`: reglas de negocio.
- `src/features/cart/application/CartContext.tsx`: estado de la aplicación.
- `src/features/cart/infrastructure/cartStorage.ts`: persistencia.
- `src/features/cart/components/CartDrawer.tsx`: interfaz del carrito.
- `README.md`: arquitectura y decisiones técnicas.

Para ejecutarlo:

```bash
npm run dev
```

Para validar:

```bash
npm test
npm run build
```

El checkout queda como punto de integración para una pasarela de pago; no procesa pedidos reales.
