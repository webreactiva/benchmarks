import { Product } from './domain/product';
import { ShoppingCart } from './domain/shopping-cart';
import { MemoryCartStorage } from './infrastructure/storage/memory-storage';
import { ICartStorage } from './infrastructure/storage/storage-interface';

async function runExample() {
  // Dependencias (Inyección de dependencias simple)
  const storage: ICartStorage = new MemoryCartStorage();
  const cart = new ShoppingCart();

  // Mock de productos
  const products: Product[] = [
    { id: 'p1', name: 'Laptop', price: 1200 },
    { id: 'p2', name: 'Mouse', price: 25 },
    { id: 'p3', name: 'Teclado', price: 50 },
  ];

  console.log('--- Iniciando Carrito de Compra ---');

  // 1. Añadir productos
  cart.addItem(products[0], 1); // Laptop
  cart.addItem(products[1], 2); // 2 Mice
  console.log('Productos añadidos. Total:', cart.getTotalPrice());

  // 2. Actualizar cantidad
  cart.updateQuantity('p2', 1); // Bajar a 1 Mouse
  console.log('Cantidad de Mouse actualizada a 1. Total:', cart.getTotalPrice());

  // 3. Eliminar producto
  cart.removeItem('p1'); // Quitar Laptop
  console.log('Laptop eliminada. Total:', cart.getTotalPrice());

  // 4. Persistencia
  await storage.saveCart(cart.getItems());
  
  // 5. Recuperar desde storage
  const savedItems = await storage.loadCart();
  console.log('Items recuperados del storage:', savedItems.length);
}

runExample().catch(console.error);
