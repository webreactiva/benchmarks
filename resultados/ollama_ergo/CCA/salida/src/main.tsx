import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { CartProvider } from './features/cart/application/CartContext';
import { products } from './features/catalog/data/products';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CartProvider catalog={products}>
      <App />
    </CartProvider>
  </StrictMode>,
);