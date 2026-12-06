import { Emitter } from './emitter.js';
import { PricingEngine } from './pricing.js';
import { CouponBook, normalizeCouponCode } from './coupons.js';
import {
  CouponError,
  LineNotFoundError,
  OutOfStockError,
  StateError,
  ValidationError,
} from './errors.js';
import { validateProduct } from './models.js';

const STATE_VERSION = 1;

/** Eventos que emite el carrito. */
export const CartEvents = Object.freeze({
  ITEM_ADDED: 'item:added',
  ITEM_UPDATED: 'item:updated',
  ITEM_REMOVED: 'item:removed',
  CLEARED: 'cart:cleared',
  COUPON_APPLIED: 'coupon:applied',
  COUPON_REMOVED: 'coupon:removed',
  RESTORED: 'cart:restored',
  PERSISTENCE_ERROR: 'persistence:error',
  ERROR: 'error',
});

/**
 * Clave interna de una línea. Sin opciones, es el id del producto;
 * con opciones (variante), se le añade una serialización estable
 * (las claves se ordenan, por lo que el orden de inserción no importa).
 */
export function lineKeyFor(productId, options = {}) {
  const keys = Object.keys(options).sort();
  if (keys.length === 0) return productId;
  const serialized = keys
    .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(String(options[key]))}`)
    .join('&');
  return `${productId}::${serialized}`;
}

function assertQuantity(quantity) {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new ValidationError(`La cantidad debe ser un entero positivo, recibido: ${quantity}`);
  }
  return quantity;
}

function assertOptions(options) {
  if (options === null || options === undefined) return {};
  if (typeof options !== 'object' || Array.isArray(options)) {
    throw new ValidationError('"options" debe ser un objeto plano de primitivos');
  }
  const entries = {};
  for (const [key, value] of Object.entries(options)) {
    if (!['string', 'number', 'boolean'].includes(typeof value)) {
      throw new ValidationError(`El valor de options "${key}" debe ser string, number o boolean`);
    }
    entries[key] = value;
  }
  return entries;
}

function deserializeItem(raw) {
  if (raw === null || typeof raw !== 'object') return null;
  const { productId, name, unitPriceCents, quantity, options } = raw;
  if (typeof productId !== 'string' || productId === '') return null;
  if (typeof name !== 'string' || name === '') return null;
  if (!Number.isInteger(unitPriceCents) || unitPriceCents < 0) return null;
  if (!Number.isInteger(quantity) || quantity <= 0) return null;
  const opts =
    options !== null && typeof options === 'object' && !Array.isArray(options) ? { ...options } : {};
  return Object.freeze({
    key: lineKeyFor(productId, opts),
    productId,
    name,
    unitPriceCents,
    quantity,
    options: Object.freeze(opts),
  });
}

/**
 * Carrito de la compra.
 *
 * - Importes en céntimos (enteros) para evitar errores de coma flotante.
 * - Precios, impuestos y envío se resuelven con estrategias inyectables.
 * - Estado serializable (JSON) y persistencia automática opcional.
 * - Eventos para integrar UI, analítica u otros módulos sin acoplamiento.
 */
export class Cart {
  #items = new Map();
  #couponCode = null;
  #pricing;
  #storage;
  #storageKey;
  #couponBook;
  #stockService;
  #autoSave;
  #emitter = new Emitter();
  #pendingSaves = Promise.resolve();

  /**
   * @param {object} [options]
   * @param {PricingEngine} [options.pricing] - Motor de precios (por defecto sin impuestos ni envío).
   * @param {StorageAdapter} [options.storage] - Adaptador de persistencia (opcional).
   * @param {string} [options.storageKey='shopping-cart'] - Clave usada en el adaptador.
   * @param {CouponBook} [options.couponBook] - Catálogo de cupones.
   * @param {{ getAvailableQuantity: (productId: string) => number | null | undefined }} [options.stockService]
   *   Servicio de stock. `null`/`undefined` = stock desconocido (sin límite).
   * @param {boolean} [options.autoSave=true] - Guardar automáticamente tras cada mutación.
   * @param {object} [options.initialState] - Estado inicial serializado (tiene prioridad sobre el almacenamiento).
   */
  constructor(options = {}) {
    if (options === null || typeof options !== 'object') {
      throw new TypeError('Las opciones del carrito deben ser un objeto');
    }
    const {
      pricing = new PricingEngine(),
      storage = null,
      storageKey = 'shopping-cart',
      couponBook = null,
      stockService = null,
      autoSave = true,
      initialState = null,
    } = options;

    if (!(pricing instanceof PricingEngine)) {
      throw new TypeError('"pricing" debe ser una instancia de PricingEngine');
    }
    if (couponBook !== null && !(couponBook instanceof CouponBook)) {
      throw new TypeError('"couponBook" debe ser una instancia de CouponBook');
    }
    if (storage !== null && (typeof storage?.getItem !== 'function' || typeof storage?.setItem !== 'function')) {
      throw new TypeError('"storage" debe implementar getItem/setItem/removeItem');
    }

    this.#pricing = pricing;
    this.#storage = storage;
    this.#storageKey = storageKey;
    this.#couponBook = couponBook;
    this.#stockService =
      typeof stockService === 'function' ? { getAvailableQuantity: stockService } : stockService;
    this.#autoSave = autoSave && storage !== null;

    if (initialState !== null) {
      this.#hydrateState(initialState, 'state');
    } else if (storage !== null) {
      this.#restoreFromStorage();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Consulta de estado                                                   */
  /* ------------------------------------------------------------------ */

  /** @returns {Readonly<Array<object>>} Copia inmutable de las líneas. */
  get items() {
    return Object.freeze([...this.#items.values()]);
  }

  /** @returns {number} Número de líneas distintas. */
  get size() {
    return this.#items.size;
  }

  /** @returns {number} Suma de unidades de todas las líneas. */
  get totalQuantity() {
    let total = 0;
    for (const item of this.#items.values()) total += item.quantity;
    return total;
  }

  get isEmpty() {
    return this.#items.size === 0;
  }

  /** @returns {string | null} Código del cupón aplicado. */
  get couponCode() {
    return this.#couponCode;
  }

  /**
   * Devuelve una línea por su clave.
   * @param {string} key
   * @returns {object | undefined}
   */
  getItem(key) {
    return this.#items.get(key);
  }

  /**
   * Desglose de precios actual (en céntimos).
   * @returns {Readonly<object>} { lines, subtotalCents, discountCents, netSubtotalCents,
   *   shippingCents, taxCents, totalCents }
   */
  getTotals() {
    return this.#pricing.compute([...this.#items.values()], { discount: this.#currentDiscount() });
  }

  /** @returns {string | null} Descripción del cupón aplicado, si existe. */
  get couponDescription() {
    if (!this.#couponCode || !this.#couponBook) return null;
    return this.#couponBook.get(this.#couponCode)?.description ?? null;
  }

  /* ------------------------------------------------------------------ */
  /* Mutaciones                                                           */
  /* ------------------------------------------------------------------ */

  /**
   * Añade un producto. Si ya existe la misma línea (producto + opciones),
   * se acumula la cantidad. El precio se congela en el momento de la primera
   * inserción (snapshot) para mantener la estabilidad del carrito.
   *
   * @param {object} product - { id, name, priceCents }
   * @param {number} [quantity=1] - Entero positivo.
   * @param {Record<string, string|number|boolean>} [options] - Variante (talla, color...).
   * @returns {Readonly<object>} La línea afectada.
   * @throws {ValidationError} Producto o cantidad inválidos.
   * @throws {OutOfStockError} Stock insuficiente (si hay stockService).
   */
  add(product, quantity = 1, options) {
    validateProduct(product);
    const qty = assertQuantity(quantity);
    const opts = assertOptions(options);
    const key = lineKeyFor(product.id, opts);
    const existing = this.#items.get(key);
    const newQuantity = (existing?.quantity ?? 0) + qty;

    this.#assertStock(product.id, newQuantity);

    if (existing) {
      const updated = Object.freeze({ ...existing, quantity: newQuantity });
      this.#items.set(key, updated);
      this.#afterMutation(CartEvents.ITEM_UPDATED, { item: updated, previousQuantity: existing.quantity });
      return updated;
    }

    const item = Object.freeze({
      key,
      productId: product.id,
      name: product.name,
      unitPriceCents: product.priceCents,
      quantity: qty,
      options: Object.freeze(opts),
    });
    this.#items.set(key, item);
    this.#afterMutation(CartEvents.ITEM_ADDED, { item });
    return item;
  }

  /**
   * Actualiza la cantidad de una línea. Con `quantity === 0` se elimina.
   * @param {string} key - Clave de la línea (ver `item.key`).
   * @param {number} quantity - Entero >= 0.
   * @returns {Readonly<object> | null} La línea actualizada, o null si se eliminó.
   * @throws {LineNotFoundError} Si la línea no existe.
   */
  updateQuantity(key, quantity) {
    const item = this.#items.get(key);
    if (!item) throw new LineNotFoundError(`Línea no encontrada: ${key}`);
    if (!Number.isInteger(quantity) || quantity < 0) {
      throw new ValidationError(`La cantidad debe ser un entero >= 0, recibido: ${quantity}`);
    }
    if (quantity === 0) {
      this.#removeItem(item);
      return null;
    }

    this.#assertStock(item.productId, quantity);
    const updated = Object.freeze({ ...item, quantity });
    this.#items.set(key, updated);
    this.#afterMutation(CartEvents.ITEM_UPDATED, { item: updated, previousQuantity: item.quantity });
    return updated;
  }

  /**
   * Elimina una línea.
   * @param {string} key
   * @returns {Readonly<object>} La línea eliminada.
   * @throws {LineNotFoundError} Si la línea no existe.
   */
  removeItem(key) {
    const item = this.#items.get(key);
    if (!item) throw new LineNotFoundError(`Línea no encontrada: ${key}`);
    this.#removeItem(item);
    return item;
  }

  /** Vacía el carrito (líneas y cupón). */
  clear() {
    const previousItems = this.items;
    this.#items.clear();
    this.#couponCode = null;
    this.#afterMutation(CartEvents.CLEARED, { items: previousItems });
  }

  /**
   * Aplica un cupón del catálogo configurado.
   * @param {string} code - Se normaliza (mayúsculas, sin espacios).
   * @throws {CouponError} Si no hay catálogo o el código no existe.
   */
  applyCoupon(code) {
    if (!this.#couponBook) {
      throw new CouponError('No hay un CouponBook configurado en este carrito');
    }
    const normalized = normalizeCouponCode(code);
    const coupon = this.#couponBook.get(normalized);
    if (!coupon) {
      throw new CouponError(`Cupón no válido: ${code}`);
    }
    this.#couponCode = normalized;
    this.#afterMutation(CartEvents.COUPON_APPLIED, { code: normalized, coupon });
  }

  /** Retira el cupón aplicado (operación idempotente). */
  removeCoupon() {
    if (this.#couponCode === null) return;
    const previous = this.#couponCode;
    this.#couponCode = null;
    this.#afterMutation(CartEvents.COUPON_REMOVED, { code: previous });
  }

  /* ------------------------------------------------------------------ */
  /* Serialización y persistencia                                         */
  /* ------------------------------------------------------------------ */

  /**
   * Estado serializable del carrito (versionado).
   * @returns {object}
   */
  toJSON() {
    return {
      version: STATE_VERSION,
      items: [...this.#items.values()].map((item) => ({ ...item, options: { ...item.options } })),
      couponCode: this.#couponCode,
    };
  }

  /**
   * Reconstruye un carrito a partir de un estado serializado.
   * Las entradas inválidas se descartan para no romper la aplicación.
   *
   * @param {object} state - Estado generado por `toJSON()`.
   * @param {object} [options] - Las mismas opciones que el constructor.
   * @returns {Cart}
   * @throws {StateError} Si la versión del estado no es compatible.
   */
  static fromJSON(state, options = {}) {
    if (state === null || state === undefined) {
      throw new StateError('El estado del carrito no puede ser null');
    }
    return new Cart({ ...options, initialState: state });
  }

  /**
   * Espera a que terminen los guardados pendientes (persistencia automática).
   * @returns {Promise<void>}
   */
  flush() {
    return this.#pendingSaves;
  }

  /* ------------------------------------------------------------------ */
  /* Eventos                                                              */
  /* ------------------------------------------------------------------ */

  /**
   * Suscribe un listener a un evento (ver `CartEvents`).
   * @param {string} event
   * @param {(payload: object) => void} handler
   * @returns {() => void} Función para cancelar la suscripción.
   */
  on(event, handler) {
    return this.#emitter.on(event, handler);
  }

  once(event, handler) {
    return this.#emitter.once(event, handler);
  }

  off(event, handler) {
    this.#emitter.off(event, handler);
  }

  /* ------------------------------------------------------------------ */
  /* Internos                                                             */
  /* ------------------------------------------------------------------ */

  #currentDiscount() {
    if (this.#couponCode === null || this.#couponBook === null) return null;
    return this.#couponBook.get(this.#couponCode)?.discount ?? null;
  }

  #removeItem(item) {
    this.#items.delete(item.key);
    this.#afterMutation(CartEvents.ITEM_REMOVED, { item });
  }

  #assertStock(productId, quantity) {
    if (!this.#stockService) return;
    const available = this.#stockService.getAvailableQuantity?.(productId);
    // Stock desconocido (null/undefined/no numérico) = sin límite.
    if (typeof available !== 'number' || !Number.isFinite(available)) return;
    if (quantity > available) {
      throw new OutOfStockError(
        `Stock insuficiente para "${productId}": solicitado ${quantity}, disponible ${available}`
      );
    }
  }

  #afterMutation(event, payload) {
    this.#emitter.emit(event, payload);
    this.#scheduleSave();
  }

  #scheduleSave() {
    if (!this.#autoSave || this.#storage === null) return;
    // Encadenamos los guardados para preservar el orden y no bloquear al llamador.
    this.#pendingSaves = this.#pendingSaves.then(async () => {
      try {
        await this.#storage.setItem(this.#storageKey, JSON.stringify(this.toJSON()));
      } catch (error) {
        this.#emitter.emit(CartEvents.PERSISTENCE_ERROR, { error, key: this.#storageKey });
      }
    });
  }

  #restoreFromStorage() {
    let raw;
    try {
      raw = this.#storage.getItem(this.#storageKey);
    } catch (error) {
      this.#emitter.emit(CartEvents.PERSISTENCE_ERROR, { error, key: this.#storageKey });
      return;
    }
    if (raw === null || raw === undefined) return;

    let state;
    try {
      state = JSON.parse(raw);
    } catch (error) {
      this.#emitter.emit(CartEvents.PERSISTENCE_ERROR, { error, key: this.#storageKey });
      return;
    }

    try {
      this.#hydrateState(state, 'storage');
    } catch (error) {
      this.#emitter.emit(CartEvents.PERSISTENCE_ERROR, { error, key: this.#storageKey });
    }
  }

  #hydrateState(state, source) {
    if (state === null || typeof state !== 'object') {
      throw new StateError('Estado del carrito inválido');
    }
    const version = state.version ?? STATE_VERSION;
    if (version !== STATE_VERSION) {
      throw new StateError(`Versión de estado no soportada: ${version} (soportada: ${STATE_VERSION})`);
    }

    this.#items.clear();
    this.#couponCode = null;

    for (const raw of Array.isArray(state.items) ? state.items : []) {
      const item = deserializeItem(raw);
      if (item) this.#items.set(item.key, item);
    }

    if (typeof state.couponCode === 'string' && state.couponCode !== '') {
      // Si el cupón ya no existe en el catálogo, se descarta.
      if (!this.#couponBook || this.#couponBook.has(state.couponCode)) {
        this.#couponCode = state.couponCode;
      }
    }

    this.#emitter.emit(CartEvents.RESTORED, {
      items: this.items,
      couponCode: this.#couponCode,
      source,
    });
  }
}
