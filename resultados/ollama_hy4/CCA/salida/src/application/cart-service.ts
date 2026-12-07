import { createHash } from 'node:crypto';
import type {
  AcquireResult,
  CartStore,
  Catalog,
  Clock,
  EventPublisher,
  IdGenerator,
  IdempotencyStore,
  Logger,
  TokenService,
} from '../ports.js';
import type {
  Cart,
  CartEventType,
  CartView,
  Product,
  Sku,
} from '../domain/types.js';
import { isCurrency, type Currency } from '../domain/money.js';
import {
  CouponError,
  DomainError,
  ForbiddenError,
  IdempotencyConflictError,
  NotFoundError,
  ProductNotFoundError,
  UnauthorizedError,
  VersionConflictError,
} from '../domain/errors.js';
import {
  addItem,
  applyCoupon,
  clear,
  createCart,
  mergeCarts,
  removeItem,
  removeCoupon,
  setQuantity,
  type CartRules,
  type ProductSnapshot,
} from '../domain/cart.js';
import { priceCart } from '../domain/pricing.js';

/** Identidad ya autenticada por la capa HTTP. El servicio no confía en IDs del body. */
export type Caller =
  | { readonly kind: 'guest'; readonly secret: string }
  | { readonly kind: 'user'; readonly userId: string };

export interface ServiceDeps {
  readonly store: CartStore;
  readonly catalog: Catalog;
  readonly idempotency: IdempotencyStore;
  readonly events: EventPublisher;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly tokens: TokenService;
  readonly logger: Logger;
  readonly rules: CartRules;
  readonly idempotencyTtlMs: number;
  readonly defaultCurrency: Currency;
}

export interface CheckoutResult {
  readonly view: CartView;
  readonly ready: boolean;
  readonly blockers: readonly string[];
}

export interface MergeResult {
  readonly view: CartView;
  readonly warnings: readonly string[];
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function toSnapshot(product: Product | null): ProductSnapshot | null {
  if (!product) return null;
  return {
    sku: product.sku,
    unitPriceMinor: product.unitPriceMinor,
    currency: product.currency,
    available: product.available,
    maxQuantityPerCart: product.maxQuantityPerCart,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface CommandParams {
  readonly kind: string;
  readonly eventType: CartEventType;
  readonly cartId: string;
  readonly caller: Caller;
  readonly sku?: Sku;
  readonly quantity?: number;
  readonly couponCode?: string;
  readonly idempotencyKey?: string;
  /** Si es false no se consulta el catálogo (permite borrar SKU retirados). */
  readonly requiresProduct: boolean;
  readonly apply: (cart: Cart, product: ProductSnapshot | null) => Cart;
  readonly eventPayload?: (before: Cart, after: Cart) => Record<string, unknown>;
}

/**
 * Orquesta los casos de uso. No conoce HTTP ni Redis: sólo los puertos.
 *
 * Patrón de escritura: LECTURA -> lógica pura en TS -> COMPARE-AND-SWAP.
 * Ante conflicto se relee y se reintenta con backoff con jitter. Es la forma
 * de escalar escrituras concurrentes sin locks distribuidos ni afinidad de
 * sesión; toda la validación de negocio vive en un único sitio (el dominio).
 */
export class CartService {
  constructor(private readonly deps: ServiceDeps) {}

  private get rules(): CartRules {
    return this.deps.rules;
  }

  // ---------------------------------------------------------------- creación

  async createGuestCart(currency: Currency = this.deps.defaultCurrency): Promise<{
    view: CartView;
    cartToken: string;
  }> {
    if (!isCurrency(currency)) throw new DomainError('VALIDATION_ERROR', 'Divisa no soportada', 400);
    const secret = this.deps.tokens.newGuestSecret();
    const now = this.deps.clock.now();
    const cart = createCart({
      id: this.deps.ids.cartId(),
      owner: { kind: 'guest', guestId: sha256(secret).slice(0, 16) },
      currency,
      guestSecretHash: this.deps.tokens.hashGuestSecret(secret),
      now,
      rules: this.rules,
    });
    await this.deps.store.getOrCreate(cart);
    await this.emit('cart.created', cart, { ownerKind: 'guest' });
    return { view: await this.toView(cart), cartToken: secret };
  }

  async getOrCreateUserCart(caller: Caller): Promise<CartView> {
    const { cart } = await this.ensureUserCart(caller);
    return this.toView(cart);
  }

  /** ID determinista por usuario: no requiere índice secundario ni lookup extra. */
  private async ensureUserCart(caller: Caller): Promise<{ cart: Cart; created: boolean }> {
    if (caller.kind !== 'user') throw new UnauthorizedError('Se requiere autenticación');
    const id = `u_${sha256(caller.userId).slice(0, 24)}`;
    const candidate = createCart({
      id,
      owner: { kind: 'user', userId: caller.userId },
      currency: this.deps.defaultCurrency,
      guestSecretHash: null,
      now: this.deps.clock.now(),
      rules: this.rules,
    });
    const { cart, created } = await this.deps.store.getOrCreate(candidate);
    if (created) await this.emit('cart.created', cart, { ownerKind: 'user' });
    return { cart, created };
  }

  // ------------------------------------------------------------------ lectura

  async getCart(cartId: string, caller: Caller): Promise<CartView> {
    const cart = await this.loadAuthorized(cartId, caller);
    const expiresAt = this.deps.clock.now() + this.rules.ttlMs;
    await this.deps.store.touch(cartId, expiresAt); // expiración deslizante
    return this.toView({ ...cart, expiresAt });
  }

  async checkout(cartId: string, caller: Caller): Promise<CheckoutResult> {
    const cart = await this.loadAuthorized(cartId, caller);
    const view = await this.toView(cart);
    const blockers = view.items
      .filter((item) => item.issue !== null || !item.available)
      .map((item) => `${item.sku}: ${item.issue ?? 'no disponible'}`);
    if (view.totals.grandTotalMinor <= 0) blockers.push('El carrito está vacío');
    await this.emit('cart.checkout_started', cart, { ready: blockers.length === 0 });
    return { view, ready: blockers.length === 0, blockers };
  }

  // --------------------------------------------------------------- mutaciones

  async addItem(
    cartId: string,
    caller: Caller,
    command: { sku: Sku; quantity: number; idempotencyKey?: string },
  ): Promise<CartView> {
    return this.runCommand({
      kind: 'add',
      eventType: 'cart.item_added',
      cartId,
      caller,
      sku: command.sku,
      quantity: command.quantity,
      idempotencyKey: command.idempotencyKey,
      requiresProduct: true,
      apply: (cart, product) => addItem(cart, product!, command.quantity, this.deps.clock.now(), this.rules),
      eventPayload: (_before, after) => ({
        sku: command.sku,
        quantity: after.lines[command.sku]?.quantity ?? 0,
        added: command.quantity,
      }),
    });
  }

  async setQuantity(
    cartId: string,
    caller: Caller,
    command: { sku: Sku; quantity: number; idempotencyKey?: string },
  ): Promise<CartView> {
    return this.runCommand({
      kind: 'set',
      eventType: command.quantity === 0 ? 'cart.item_removed' : 'cart.item_updated',
      cartId,
      caller,
      sku: command.sku,
      quantity: command.quantity,
      idempotencyKey: command.idempotencyKey,
      requiresProduct: command.quantity > 0,
      apply: (cart, product) =>
        setQuantity(cart, product!, command.quantity, this.deps.clock.now(), this.rules),
      eventPayload: (_before, after) => ({
        sku: command.sku,
        quantity: after.lines[command.sku]?.quantity ?? 0,
      }),
    });
  }

  async removeItem(
    cartId: string,
    caller: Caller,
    command: { sku: Sku; idempotencyKey?: string },
  ): Promise<CartView> {
    return this.runCommand({
      kind: 'remove',
      eventType: 'cart.item_removed',
      cartId,
      caller,
      sku: command.sku,
      idempotencyKey: command.idempotencyKey,
      requiresProduct: false,
      apply: (cart) => removeItem(cart, command.sku, this.deps.clock.now(), this.rules),
      eventPayload: () => ({ sku: command.sku }),
    });
  }

  async clear(
    cartId: string,
    caller: Caller,
    command: { idempotencyKey?: string } = {},
  ): Promise<CartView> {
    return this.runCommand({
      kind: 'clear',
      eventType: 'cart.cleared',
      cartId,
      caller,
      idempotencyKey: command.idempotencyKey,
      requiresProduct: false,
      apply: (cart) => clear(cart, this.deps.clock.now(), this.rules),
    });
  }

  async applyCoupon(
    cartId: string,
    caller: Caller,
    command: { code: string; idempotencyKey?: string },
  ): Promise<CartView> {
    const code = command.code.toUpperCase();
    const coupon = await this.deps.catalog.getCoupon(code);
    if (!coupon || !coupon.active) throw new CouponError(code, 'no existe o está inactivo');
    return this.runCommand({
      kind: 'coupon',
      eventType: 'cart.coupon_applied',
      cartId,
      caller,
      couponCode: code,
      idempotencyKey: command.idempotencyKey,
      requiresProduct: false,
      apply: (cart) => applyCoupon(cart, code, this.deps.clock.now(), this.rules),
      eventPayload: () => ({ code }),
    });
  }

  async removeCoupon(
    cartId: string,
    caller: Caller,
    command: { idempotencyKey?: string } = {},
  ): Promise<CartView> {
    return this.runCommand({
      kind: 'uncoupon',
      eventType: 'cart.coupon_removed',
      cartId,
      caller,
      idempotencyKey: command.idempotencyKey,
      requiresProduct: false,
      apply: (cart) => removeCoupon(cart, this.deps.clock.now(), this.rules),
      eventPayload: () => ({ code: null }),
    });
  }

  // ------------------------------------------------------------------- fusión

  /**
   * Fusiona el carrito de invitado en el del usuario al hacer login.
   * Es idempotente: si el carrito invitado ya fue borrado por un intento
   * anterior, devuelve el carrito resultante sin volver a sumar líneas.
   */
  async merge(
    caller: Caller,
    command: { guestCartId: string; guestToken: string },
  ): Promise<MergeResult> {
    if (caller.kind !== 'user') throw new UnauthorizedError('Se requiere autenticación');

    // Validación temprana del secreto. Si el carrito invitado ya fue borrado
    // por una fusión anterior, se tolera: el bucle devolverá el estado actual
    // sin volver a sumar líneas (la fusión es idempotente).
    try {
      await this.loadAuthorized(command.guestCartId, { kind: 'guest', secret: command.guestToken });
    } catch (error) {
      if (!(error instanceof NotFoundError)) throw error;
    }

    let lastError: unknown = new VersionConflictError('No se pudo completar la fusión');
    for (let attempt = 0; attempt < this.rules.maxCasRetries; attempt++) {
      const { cart: dest } = await this.ensureUserCart(caller);
      const source = await this.deps.store.get(command.guestCartId);

      if (!source) {
        // Ya fusionado (o caducado): devolver el estado actual, sin duplicar.
        return { view: await this.toView(dest), warnings: [] };
      }
      if (source.owner.kind !== 'guest') throw new ForbiddenError('El carrito origen no es de invitado');
      if (
        !source.guestSecretHash ||
        !this.deps.tokens.guestSecretMatches(command.guestToken, source.guestSecretHash)
      ) {
        throw new ForbiddenError('Token de carrito invitado no válido');
      }

      const skus = [...new Set([...Object.keys(dest.lines), ...Object.keys(source.lines)])];
      const products = skus.length ? await this.deps.catalog.getProducts(skus) : {};
      const snapshots: Record<Sku, ProductSnapshot | null> = {};
      for (const sku of skus) snapshots[sku] = toSnapshot(products[sku] ?? null);

      const { cart: merged, warnings } = mergeCarts(
        dest,
        source,
        snapshots,
        this.deps.clock.now(),
        this.rules,
      );

      try {
        await this.deps.store.compareAndSwapPair(
          merged,
          dest.version,
          source.id,
          source.version,
        );
        await this.emit('cart.merged', merged, {
          guestCartId: source.id,
          mergedLines: Object.keys(source.lines).length,
          warnings,
        });
        return { view: await this.toView(merged), warnings };
      } catch (error) {
        if (error instanceof VersionConflictError || error instanceof NotFoundError) {
          lastError = error;
          // Backoff exponencial con jitter y TOPE: evita esperas enormes
          // cuando hay mucha contención sobre el mismo carrito.
          await sleep(Math.min(2 * 2 ** attempt, 50) + Math.random() * 8);
          continue;
        }
        throw error;
      }
    }
    throw lastError;
  }

  // --------------------------------------------------------------- internos

  private async loadAuthorized(cartId: string, caller: Caller): Promise<Cart> {
    const cart = await this.deps.store.get(cartId);
    if (!cart) throw new NotFoundError();
    if (cart.owner.kind === 'guest') {
      if (
        caller.kind !== 'guest' ||
        !cart.guestSecretHash ||
        !this.deps.tokens.guestSecretMatches(caller.secret, cart.guestSecretHash)
      ) {
        throw new ForbiddenError('Token de carrito no válido');
      }
    } else if (caller.kind !== 'user' || caller.userId !== cart.owner.userId) {
      throw new ForbiddenError('El carrito pertenece a otro usuario');
    }
    return cart;
  }

  private async toView(cart: Cart): Promise<CartView> {
    const skus = Object.keys(cart.lines);
    // Una sola llamada por LOTE al catálogo, sin N+1 ni importes del cliente.
    const products = skus.length ? await this.deps.catalog.getProducts(skus) : {};
    const coupon = cart.couponCode ? await this.deps.catalog.getCoupon(cart.couponCode) : null;
    return priceCart({ cart, products, coupon, rules: this.rules }).view;
  }

  private async runCommand(params: CommandParams): Promise<CartView> {
    const identity =
      params.caller.kind === 'user'
        ? `u:${params.caller.userId}`
        : `g:${sha256(params.caller.secret)}`;
    const key = params.idempotencyKey
      ? sha256(`${identity}:${params.kind}:${params.cartId}:${params.idempotencyKey}`)
      : null;
    const requestHash = sha256(
      JSON.stringify({
        identity,
        kind: params.kind,
        cartId: params.cartId,
        sku: params.sku ?? null,
        quantity: params.quantity ?? null,
        couponCode: params.couponCode ?? null,
      }),
    );

    if (key) {
      const acquired = await this.acquireIdempotency(key, requestHash);
      if (acquired.kind === 'replay') return acquired.response.body as CartView;
    }

    try {
      const view = await this.withCas(params);
      if (key) {
        await this.deps.idempotency.complete(key, { status: 200, body: view }, this.deps.idempotencyTtlMs);
      }
      return view;
    } catch (error) {
      // Si el comando falló, liberar la marca para que el reintento pueda ejecutarse.
      if (key) {
        await this.deps.idempotency.release(key).catch(() => undefined);
      }
      throw error;
    }
  }

  /**
   * Si dos peticiones idénticas llegan a la vez, la segunda espera a que la
   * primera termine y devuelve su MISMA respuesta (en vez de un 409). Sólo un
   * payload distinto con la misma clave se rechaza.
   */
  private async acquireIdempotency(key: string, requestHash: string): Promise<AcquireResult> {
    for (let attempt = 0; attempt < 30; attempt++) {
      try {
        return await this.deps.idempotency.acquire(key, requestHash, this.deps.idempotencyTtlMs);
      } catch (error) {
        if (error instanceof IdempotencyConflictError && error.reason === 'IN_PROGRESS') {
          await sleep(5 + Math.random() * 10);
          continue;
        }
        throw error;
      }
    }
    throw new IdempotencyConflictError('No se pudo resolver la petición concurrente');
  }

  private async withCas(params: CommandParams): Promise<CartView> {
    let lastError: unknown = new VersionConflictError();
    for (let attempt = 0; attempt < this.rules.maxCasRetries; attempt++) {
      const cart = await this.loadAuthorized(params.cartId, params.caller);

      let product: ProductSnapshot | null = null;
      if (params.requiresProduct && params.sku) {
        const fromCatalog = (await this.deps.catalog.getProducts([params.sku]))[params.sku] ?? null;
        if (!fromCatalog) throw new ProductNotFoundError(params.sku);
        product = toSnapshot(fromCatalog);
      }

      const next = params.apply(cart, product);
      // Operación sin efecto (p. ej. borrar un SKU inexistente): ni escritura ni evento.
      if (next === cart) return this.toView(cart);

      try {
        await this.deps.store.compareAndSwap(next, cart.version);
        await this.emit(
          params.eventType,
          next,
          params.eventPayload?.(cart, next) ?? {},
        );
        return this.toView(next);
      } catch (error) {
        if (error instanceof VersionConflictError) {
          lastError = error;
          // Backoff exponencial con jitter y TOPE: evita esperas enormes
          // cuando hay mucha contención sobre el mismo carrito.
          await sleep(Math.min(2 * 2 ** attempt, 50) + Math.random() * 8);
          continue;
        }
        throw error;
      }
    }
    throw lastError;
  }

  /** Publicación best-effort: un fallo del bus nunca pierde la operación del carrito. */
  private async emit(
    type: CartEventType,
    cart: Cart,
    payload: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.deps.events.publish({
        eventId: this.deps.ids.eventId(),
        type,
        occurredAt: this.deps.clock.now(),
        cartId: cart.id,
        userId: cart.owner.kind === 'user' ? cart.owner.userId : null,
        version: cart.version,
        payload,
      });
    } catch (error) {
      this.deps.logger.error('No se pudo publicar el evento de carrito', {
        type,
        cartId: cart.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
