import { useState } from 'react';
import { ProductCard } from '../features/catalog/components/ProductCard';
import { products } from '../features/catalog/data/products';
import { useCart } from '../features/cart/application/CartContext';
import { CartDrawer } from '../features/cart/components/CartDrawer';
import { Icon } from '../shared/components/Icon';

export function App() {
  const [isCartOpen, setIsCartOpen] = useState(false);
  const { summary } = useCart();

  return (
    <>
      <a className="skip-link" href="#products">
        Saltar al catálogo
      </a>

      <header className="site-header">
        <div className="container header-content">
          <a aria-label="Nexo, inicio" className="logo" href="#">
            <span className="logo-mark">n</span>
            nexo
          </a>

          <div className="header-actions">
            <span className="header-promise">
              <Icon name="leaf" size={17} />
              Envío consciente
            </span>
            <button
              aria-label={`Abrir carrito, ${summary.itemCount} productos`}
              className="cart-button"
              onClick={() => setIsCartOpen(true)}
              type="button"
            >
              <Icon name="bag" size={20} />
              <span>Carrito</span>
              {summary.itemCount > 0 && (
                <span className="cart-count">{summary.itemCount}</span>
              )}
            </button>
          </div>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="container hero-grid">
            <div className="hero-copy">
              <p className="hero-kicker">
                <span />
                Diseño para todos los días
              </p>
              <h1>
                Menos ruido.
                <br />
                <em>Mejores objetos.</em>
              </h1>
              <p className="hero-description">
                Una selección de tecnología y accesorios pensada para durar.
                Compra fácil, sin distracciones.
              </p>
              <a className="hero-cta" href="#products">
                Explorar la colección
                <Icon name="arrowRight" size={19} />
              </a>
            </div>

            <div aria-hidden="true" className="hero-visual">
              <div className="hero-circle" />
              <div className="hero-product">
                <span className="hero-product-tag">Selección Nexo · 01</span>
                <img
                  alt=""
                  src="https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=85"
                />
                <div className="hero-product-caption">
                  <span>Audio esencial</span>
                  <strong>Aurora Headphones</strong>
                </div>
              </div>
              <div className="hero-floating-note">
                <Icon name="check" size={16} />
                Envío gratis desde 80 €
              </div>
            </div>
          </div>
        </section>

        <section className="benefits" aria-label="Ventajas de compra">
          <div className="container benefits-grid">
            <div>
              <Icon name="truck" />
              <span>
                <strong>Envío 24/48 h</strong>
                Gratis desde 80 €
              </span>
            </div>
            <div>
              <Icon name="shield" />
              <span>
                <strong>Pago protegido</strong>
                Tus datos, siempre seguros
              </span>
            </div>
            <div>
              <Icon name="package" />
              <span>
                <strong>Devolución sencilla</strong>
                Tienes 30 días
              </span>
            </div>
          </div>
        </section>

        <section className="catalog container" id="products">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Nuestra selección</p>
              <h2>Objetos con propósito</h2>
            </div>
            <p>
              {products.length} productos · Calidad por encima de cantidad
            </p>
          </div>

          <div className="product-grid">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-content">
          <a aria-label="Nexo, inicio" className="logo logo-footer" href="#">
            <span className="logo-mark">n</span>
            nexo
          </a>
          <p>Objetos útiles. Decisiones conscientes.</p>
          <p>© 2026 Nexo</p>
        </div>
      </footer>

      {isCartOpen && <CartDrawer onClose={() => setIsCartOpen(false)} />}
    </>
  );
}
