import { useEffect, useRef, useState } from 'react';
import { formatMoney } from '../../../shared/lib/money';
import { Icon } from '../../../shared/components/Icon';
import { useCart } from '../../cart/application/CartContext';
import type { Product } from '../model/product';

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const { addItem, state } = useCart();
  const [justAdded, setJustAdded] = useState(false);
  const feedbackTimer = useRef<number | null>(null);
  const quantityInCart = state.items[product.id]?.quantity ?? 0;
  const isAtStockLimit = quantityInCart >= product.stock;

  useEffect(
    () => () => {
      if (feedbackTimer.current !== null) {
        window.clearTimeout(feedbackTimer.current);
      }
    },
    [],
  );

  function handleAdd() {
    addItem(product);
    setJustAdded(true);

    if (feedbackTimer.current !== null) {
      window.clearTimeout(feedbackTimer.current);
    }

    feedbackTimer.current = window.setTimeout(() => setJustAdded(false), 1400);
  }

  const buttonLabel =
    product.stock === 0
      ? 'Agotado'
      : isAtStockLimit
        ? 'Máximo alcanzado'
        : justAdded
          ? 'Añadido'
          : quantityInCart > 0
            ? 'Añadir otra'
            : 'Añadir al carrito';

  return (
    <article className="product-card">
      <div className="product-image-wrap">
        <img
          alt=""
          className="product-image"
          loading="lazy"
          src={product.image}
        />
        {product.badge && <span className="product-badge">{product.badge}</span>}
        {product.stock <= 3 && product.stock > 0 && (
          <span className="stock-badge">Últimas unidades</span>
        )}
      </div>

      <div className="product-content">
        <p className="product-category">{product.category}</p>
        <h3>{product.name}</h3>
        <p className="product-description">{product.description}</p>

        <div className="product-footer">
          <div>
            <strong className="product-price">
              {formatMoney(product.priceCents)}
            </strong>
            {quantityInCart > 0 && (
              <span className="in-cart-label">
                {quantityInCart} en el carrito
              </span>
            )}
          </div>

          <button
            aria-label={`${buttonLabel}: ${product.name}`}
            className={`add-button ${justAdded ? 'is-added' : ''}`}
            disabled={product.stock === 0 || isAtStockLimit}
            onClick={handleAdd}
            type="button"
          >
            <Icon name={justAdded ? 'check' : 'plus'} size={18} />
            <span>{buttonLabel}</span>
          </button>
        </div>
      </div>
    </article>
  );
}