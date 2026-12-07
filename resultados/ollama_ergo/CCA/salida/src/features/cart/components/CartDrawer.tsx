import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../../shared/components/Icon';
import { formatMoney } from '../../../shared/lib/money';
import { useCart } from '../application/CartContext';

interface CartDrawerProps {
  onClose: () => void;
}

export function CartDrawer({ onClose }: CartDrawerProps) {
  const { items, summary, setQuantity, removeItem, clearCart } = useCart();
  const [showCheckoutNote, setShowCheckoutNote] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  return (
    <div className="drawer-layer">
      <button
        aria-label="Cerrar carrito"
        className="drawer-backdrop"
        onClick={onClose}
        tabIndex={-1}
        type="button"
      />

      <aside
        aria-labelledby="cart-title"
        aria-modal="true"
        className="cart-drawer"
        role="dialog"
      >
        <header className="cart-header">
          <div>
            <p className="eyebrow">Tu selección</p>
            <h2 id="cart-title">
              Carrito <span>({summary.itemCount})</span>
            </h2>
          </div>
          <button
            aria-label="Cerrar carrito"
            className="icon-button"
            onClick={onClose}
            ref={closeButtonRef}
            type="button"
          >
            <Icon name="close" />
          </button>
        </header>

        {items.length === 0 ? (
          <div className="empty-cart">
            <div className="empty-cart-icon">
              <Icon name="bag" size={32} />
            </div>
            <h3>Tu carrito está vacío</h3>
            <p>Descubre algo que te guste y añádelo a tu selección.</p>
            <button className="primary-button" onClick={onClose} type="button">
              Explorar productos
              <Icon name="arrowRight" size={18} />
            </button>
          </div>
        ) : (
          <>
            <div className="shipping-progress">
              <div className="shipping-message">
                <Icon name="truck" size={19} />
                {summary.amountToFreeShippingCents > 0 ? (
                  <p>
                    Te faltan{' '}
                    <strong>
                      {formatMoney(summary.amountToFreeShippingCents)}
                    </strong>{' '}
                    para envío gratis
                  </p>
                ) : (
                  <p>
                    <strong>¡Tienes envío gratis!</strong>
                  </p>
                )}
              </div>
              <div
                aria-label="Progreso para envío gratis"
                aria-valuemax={100}
                aria-valuemin={0}
                aria-valuenow={Math.round(summary.freeShippingProgress)}
                className="progress-track"
                role="progressbar"
              >
                <span
                  style={{ width: `${summary.freeShippingProgress}%` }}
                />
              </div>
            </div>

            <ul className="cart-items">
              {items.map((item) => (
                <li className="cart-item" key={item.productId}>
                  <img alt="" className="cart-item-image" src={item.image} />

                  <div className="cart-item-info">
                    <div className="cart-item-heading">
                      <div>
                        <h3>{item.name}</h3>
                        <p>{formatMoney(item.priceCents)} / unidad</p>
                      </div>
                      <button
                        aria-label={`Eliminar ${item.name} del carrito`}
                        className="remove-button"
                        onClick={() => removeItem(item.productId)}
                        type="button"
                      >
                        <Icon name="trash" size={18} />
                      </button>
                    </div>

                    <div className="cart-item-bottom">
                      <div className="quantity-control">
                        <button
                          aria-label={`Reducir cantidad de ${item.name}`}
                          onClick={() =>
                            setQuantity(item.productId, item.quantity - 1)
                          }
                          type="button"
                        >
                          <Icon name="minus" size={15} />
                        </button>
                        <span aria-live="polite">{item.quantity}</span>
                        <button
                          aria-label={`Aumentar cantidad de ${item.name}`}
                          disabled={item.quantity >= item.stock}
                          onClick={() =>
                            setQuantity(item.productId, item.quantity + 1)
                          }
                          type="button"
                        >
                          <Icon name="plus" size={15} />
                        </button>
                      </div>
                      <strong>
                        {formatMoney(item.priceCents * item.quantity)}
                      </strong>
                    </div>

                    {item.quantity >= item.stock && (
                      <p className="stock-limit">Stock máximo disponible</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            <footer className="cart-summary">
              <button
                className="clear-button"
                onClick={clearCart}
                type="button"
              >
                Vaciar carrito
              </button>

              <dl>
                <div>
                  <dt>Subtotal</dt>
                  <dd>{formatMoney(summary.subtotalCents)}</dd>
                </div>
                <div>
                  <dt>Envío</dt>
                  <dd>
                    {summary.shippingCents === 0
                      ? 'Gratis'
                      : formatMoney(summary.shippingCents)}
                  </dd>
                </div>
                <div className="summary-total">
                  <dt>Total</dt>
                  <dd>{formatMoney(summary.totalCents)}</dd>
                </div>
              </dl>

              <button
                className="checkout-button"
                onClick={() => setShowCheckoutNote(true)}
                type="button"
              >
                Finalizar compra
                <Icon name="arrowRight" size={18} />
              </button>

              {showCheckoutNote ? (
                <p className="checkout-note" role="status">
                  Demo lista para conectar con tu pasarela de pago.
                </p>
              ) : (
                <p className="secure-note">
                  <Icon name="shield" size={15} />
                  Compra segura y devolución en 30 días
                </p>
              )}
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}
