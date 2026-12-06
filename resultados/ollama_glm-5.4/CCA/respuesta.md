La carpeta está vacía y hay Node 22 disponible. Voy a construir un carrito de compra en JavaScript (ES modules, sin dependencias) con arquitectura extensible: motor de precios basado en estrategias, cupones, stock, eventos y persistencia intercambiable.

---

Ahora el motor de precios (estrategias), catálogo de cupones y almacenamiento:

---

Ahora la clase principal `Cart`:

---

Ahora los tests con `node:test`:

---

Corrijo una línea errónea que se me coló en el test:

---

Los 5 fallos son errores míos en los tests, no en la implementación. Los corrijo:

---

`fromJSON(null)` se colaba por el valor por defecto del constructor. Lo corrijo en la API pública:

---

25/25 tests en verde. Ahora el ejemplo ejecutable y la documentación:

---

El demo funciona y la restauración de sesión es correcta. Termino con el README:

---

Verificación final:

---

Listo. He implementado un carrito de la compra escalable en JavaScript (ES modules, sin dependencias) en la carpeta actual. Todo verificado: **25/25 tests pasan** y el demo funciona, incluida la restauración de sesión desde persistencia.

## Lo que hay

```
src/
├── Cart.js        Núcleo: líneas, variantes, stock, eventos, persistencia
├── pricing.js     PricingEngine + estrategias (descuento, envío, impuestos)
├── coupons.js     CouponBook (código → estrategia de descuento)
├── storage.js     Contrato StorageAdapter + adaptadores memoria/localStorage
├── models.js      Validación de productos
├── money.js       toCents / formatCents
├── errors.js      Errores tipados (ValidationError, OutOfStockError...)
└── emitter.js     Eventos con aislamiento de fallos de listeners
test/              25 tests con node:test (npm test)
examples/demo.js   Recibo completo con dos sesiones (npm run demo)
README.md          Documentación en español
```

## Por qué es escalable

- **Estrategias inyectables**: el pipeline `subtotal → descuento → envío → impuestos → total` permite sustituir cualquier regla (IVA por país, envío por peso, descuentos por segmento) sin tocar el núcleo.
- **Importes en céntimos enteros** para evitar errores de coma flotante, con redondeo determinista.
- **Variantes** (`options` como talla/color) que generan líneas independientes y se acumulan correctamente.
- **Stock, cupones y persistencia** como servicios opcionales inyectables; el estado es JSON versionado (`toJSON` / `fromJSON`) con restauración tolerante a datos corruptos.
- **Eventos** (`item:added`, `coupon:applied`, `persistence:error`...) para conectar UI, analítica u otros módulos sin acoplamiento.

Ejemplo de uso mínimo:

```js
const cart = new Cart({
  pricing: new PricingEngine({ tax: percentageTax(21), shipping: freeShippingOver(5000, 590) }),
  couponBook,
  storage: new InMemoryStorageAdapter(),
});
cart.add(createProduct({ id: 'camiseta', name: 'Camiseta', priceCents: 1999 }), 2, { talla: 'M' });
cart.applyCoupon('verano10');
formatCents(cart.getTotals().totalCents);
```
