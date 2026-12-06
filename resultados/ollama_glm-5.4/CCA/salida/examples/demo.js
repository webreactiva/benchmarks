/**
 * Ejemplo de uso del carrito: productos con variantes, cupones, impuestos,
 * envío, stock, eventos y persistencia.
 *
 * Ejecutar: npm run demo
 */
import {
  Cart,
  CartEvents,
  CouponBook,
  InMemoryStorageAdapter,
  PricingEngine,
  createProduct,
  fixedDiscount,
  formatCents,
  freeShippingOver,
  percentageDiscount,
  percentageTax,
} from '../src/index.js';

// --- Catálogo de productos (los precios siempre en céntimos) ------------
const camiseta = createProduct({
  id: 'camiseta',
  name: 'Camiseta básica',
  priceCents: 1999,
  category: 'ropa',
});
const taza = createProduct({ id: 'taza', name: 'Taza', priceCents: 895, category: 'regalos' });

// --- Reglas de negocio inyectables --------------------------------------
const couponBook = new CouponBook()
  .register('VERANO10', { description: '10% de descuento', discount: percentageDiscount(10) })
  .register('BIENVENIDA5', { description: '5 € de descuento', discount: fixedDiscount(500) });

const pricing = new PricingEngine({
  tax: percentageTax(21), // IVA del 21 %
  shipping: freeShippingOver(5000, 590), // envío gratis a partir de 50 €
});

const storage = new InMemoryStorageAdapter();

const cart = new Cart({ pricing, couponBook, storage, storageKey: 'demo:cart' });

// --- Observabilidad: la UI o la analítica escuchan eventos --------------
cart.on(CartEvents.ITEM_ADDED, ({ item }) =>
  console.log(`· añadido: ${item.name} x${item.quantity} (${formatCents(item.unitPriceCents)})`)
);
cart.on(CartEvents.COUPON_APPLIED, ({ code }) => console.log(`· cupón aplicado: ${code}`));
cart.on(CartEvents.PERSISTENCE_ERROR, ({ error }) => console.error('· error de persistencia:', error));

// --- Operaciones ---------------------------------------------------------
cart.add(camiseta, 2, { talla: 'M', color: 'negro' });
cart.add(camiseta, 1, { talla: 'L', color: 'negro' });
cart.add(taza, 1);
cart.updateQuantity(cart.items[1].key, 2);
cart.applyCoupon('verano10');

printReceipt('Sesión 1', cart);
await cart.flush();

// --- Segunda sesión: el estado se restaura del almacenamiento -----------
const cart2 = new Cart({ pricing, couponBook, storage, storageKey: 'demo:cart' });
printReceipt('Sesión 2 (restaurada)', cart2);

function printReceipt(title, c) {
  const totals = c.getTotals();
  console.log(`\n=== ${title} ===`);
  for (const line of totals.lines) {
    const options = Object.keys(line.options).length
      ? ` [${Object.entries(line.options).map(([k, v]) => `${k}: ${v}`).join(', ')}]`
      : '';
    console.log(`  ${line.name}${options}  x${line.quantity}  ${formatCents(line.lineTotalCents)}`);
  }
  console.log('  ---------------------------------');
  console.log(`  Subtotal:   ${formatCents(totals.subtotalCents)}`);
  if (totals.discountCents > 0) {
    console.log(`  Descuento: -${formatCents(totals.discountCents)} (${c.couponDescription})`);
  }
  console.log(`  Envío:      ${formatCents(totals.shippingCents)}`);
  console.log(`  Impuestos:  ${formatCents(totals.taxCents)}`);
  console.log(`  TOTAL:      ${formatCents(totals.totalCents)}`);
}
