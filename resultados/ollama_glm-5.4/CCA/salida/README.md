# Carrito de la compra escalable

Carrito de compra para Node.js y navegador, sin dependencias, diseñado para crecer:
el núcleo (`Cart`) es estable y toda regla de negocio (precios, impuestos, envío,
cupones, stock, persistencia) es un componente intercambiable.

```
npm test        # 25 tests (node:test)
npm run demo    # ejemplo ejecutable
```

## Características

- **Importes en céntimos enteros** — evita errores de coma flotante (`priceCents: 1999`).
- **Motor de precios por estrategias** — descuento → envío → impuestos → total,
  cada etapa sustituible sin tocar el resto (`PricingEngine`).
- **Cupones** — porcentaje, cantidad fija o estrategias propias (`CouponBook`).
- **Variantes** — `options` (talla, color...) generan líneas distintas que se acumulan por separado.
- **Stock** — servicio inyectable; desconocido (`null`) = sin límite.
- **Eventos** — `item:added`, `item:removed`, `cart:cleared`, `coupon:applied`... para conectar UI o analítica sin acoplamiento.
- **Persistencia** — adaptadores `InMemoryStorageAdapter` / `LocalStorageAdapter` (o el tuyo propio) con guardado automático y restauración al reconstruir el carrito.
- **Serialización versionada** — `toJSON()` / `Cart.fromJSON()`.

## Uso básico

```js
import {
  Cart, PricingEngine, CouponBook,
  percentageDiscount, percentageTax, freeShippingOver,
  InMemoryStorageAdapter, createProduct, formatCents,
} from './src/index.js';

const couponBook = new CouponBook().register('VERANO10', {
  description: '10% de descuento',
  discount: percentageDiscount(10),
});

const cart = new Cart({
  pricing: new PricingEngine({ tax: percentageTax(21), shipping: freeShippingOver(5000, 590) }),
  couponBook,
  storage: new InMemoryStorageAdapter(),
});

cart.on('item:added', ({ item }) => console.log('añadido', item.name));

const camiseta = createProduct({ id: 'camiseta', name: 'Camiseta', priceCents: 1999 });
cart.add(camiseta, 2, { talla: 'M' });
cart.add({ id: 'taza', name: 'Taza', priceCents: 895 });
cart.applyCoupon('verano10'); // se normaliza a "VERANO10"

const totals = cart.getTotals();
console.log(formatCents(totals.totalCents)); // "XX,XX €"
```

## Arquitectura

```
src/
├── Cart.js        # Núcleo: líneas, cupón, stock, eventos, persistencia
├── pricing.js     # PricingEngine + estrategias (descuento, envío, impuestos)
├── coupons.js     # CouponBook (código -> estrategia de descuento)
├── storage.js     # Contrato StorageAdapter + adaptadores memory/localStorage
├── models.js      # Validación y fábrica de productos
├── money.js       # toCents / formatCents
├── errors.js      # Jerarquía de errores del dominio
├── emitter.js     # Emisor de eventos con aislamiento de errores
└── index.js       # API pública
```

Pipeline de `getTotals()`:

```
subtotal → descuento (cupón) → envío → impuestos → total
```

El contexto que reciben las estrategias incluye `lines`, `subtotalCents`,
`discountCents`, `netSubtotalCents` y `shippingCents` (según la etapa), de modo
que una estrategia personalizada puede decidir con toda la información.

## Puntos de extensión

| Necesidad | Extensión |
| --- | --- |
| Nueva regla de descuento | Función `(ctx) => céntimos`; regístrala en un `CouponBook` |
| Impuestos por país o categoría | Estrategia `tax` propia en `new PricingEngine({ tax })` |
| Envío por peso, zona... | Estrategia `shipping` propia (recibe las líneas del carrito) |
| Persistencia en servidor / IndexedDB | Implementa `getItem`/`setItem`/`removeItem` (ver `storage.js`) |
| Control de stock | Servicio con `getAvailableQuantity(productId)` |
| Recalcular UI, analítica | Suscríbete a los eventos con `cart.on(...)` |
| Migrar el estado guardado | `toJSON()` / `Cart.fromJSON(estado, opciones)`; el estado lleva `version` |

Ejemplo de estrategia de envío personalizada:

```js
const shippingByWeight = ({ lines }) => {
  const WEIGHT = { camiseta: 200, taza: 400 }; // gramos, datos de catálogo
  const grams = lines.reduce((sum, l) => sum + WEIGHT[l.productId] * l.quantity, 0);
  return Math.ceil(grams / 1000) * 350; // 3,50 € por kg fraccionado
};
new PricingEngine({ shipping: shippingByWeight });
```

Ejemplo de adaptador de persistencia propio:

```js
const apiStorage = {
  getItem: (key) => localStorage.getItem(key), // síncrono en el constructor
  setItem: async (key, value) => fetch(`/api/cart/${key}`, { method: 'PUT', body: value }),
  removeItem: async (key) => fetch(`/api/cart/${key}`, { method: 'DELETE' }),
};
```

## Reglas del dominio

- `add(product, quantity, options)`: si la línea ya existe acumula la cantidad;
  el precio queda congelado en el momento de la primera inserción (snapshot).
- Las líneas se identifican por `productId` + `options` (el orden de las claves no importa).
- `updateQuantity(key, 0)` elimina la línea; cantidades inválidas lanzan `ValidationError`.
- El descuento nunca supera el subtotal: el total nunca es negativo.
- Un carrito vacío no paga envío.
- El estado restaurado cuyos elementos no superen la validación se descartan
  (un carrito corrupto nunca rompe la aplicación).
- Los errores de listeners y de persistencia no interrumpen las operaciones:
  se notifican en los canales `error` y `persistence:error`.

## API principal

### `new Cart(options)`

| Opción | Descripción | Por defecto |
| --- | --- | --- |
| `pricing` | `PricingEngine` | sin impuestos ni envío |
| `storage` | adaptador de persistencia | `null` (sin persistencia) |
| `storageKey` | clave del estado en el adaptador | `'shopping-cart'` |
| `couponBook` | `CouponBook` | `null` |
| `stockService` | `{ getAvailableQuantity }` o función | `null` |
| `autoSave` | guardar tras cada mutación | `true` |
| `initialState` | estado inicial serializado | restauración desde `storage` |

### Métodos

| Método | Descripción |
| --- | --- |
| `add(product, qty = 1, options)` | Añade/acumula una línea |
| `updateQuantity(key, qty)` | Actualiza cantidad (`0` elimina) |
| `removeItem(key)` | Elimina una línea |
| `clear()` | Vacía líneas y cupón |
| `applyCoupon(code)` / `removeCoupon()` | Gestiona el cupón activo |
| `getTotals()` | Desglose completo en céntimos |
| `items`, `size`, `totalQuantity`, `isEmpty`, `couponCode`, `couponDescription` | Consultas |
| `toJSON()` / `Cart.fromJSON(estado, opciones)` | Serialización versionada |
| `flush()` | Espera los guardados pendientes |
| `on` / `once` / `off` | Suscripción a eventos |

### Eventos (`CartEvents`)

| Evento | Payload |
| --- | --- |
| `item:added` | `{ item }` |
| `item:updated` | `{ item, previousQuantity }` |
| `item:removed` | `{ item }` |
| `cart:cleared` | `{ items }` |
| `coupon:applied` / `coupon:removed` | `{ code }` |
| `cart:restored` | `{ items, couponCode, source }` |
| `persistence:error` | `{ error, key }` |
| `error` | `{ event, error }` — error de un listener |

## Nota sobre céntimos

`priceCents: 1999` son 19,99 €. Los porcentajes se redondean al céntimo más
cercano (`Math.round`) y las estrategias devuelven céntimos enteros; usa
`toCents(19.99)` para convertir importes y `formatCents(1999)` para mostrarlos.
