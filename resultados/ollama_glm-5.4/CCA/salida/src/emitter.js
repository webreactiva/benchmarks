/**
 * Emisor de eventos mínimo, sin dependencias.
 * - Los errores de un listener no interrumpen la operación del carrito:
 *   se reenvían al canal "error" ({ event, error }).
 * - Si nadie escucha el canal "error", el error se descarta para no romper el flujo.
 */
export class Emitter {
  #handlers = new Map();

  on(event, handler) {
    if (typeof handler !== 'function') {
      throw new TypeError('El handler debe ser una función');
    }
    if (!this.#handlers.has(event)) this.#handlers.set(event, new Set());
    this.#handlers.get(event).add(handler);
    return () => this.off(event, handler);
  }

  once(event, handler) {
    const off = this.on(event, (...args) => {
      off();
      handler(...args);
    });
    return off;
  }

  off(event, handler) {
    this.#handlers.get(event)?.delete(handler);
  }

  emit(event, payload) {
    const handlers = this.#handlers.get(event);
    if (!handlers || handlers.size === 0) return;
    for (const handler of [...handlers]) {
      try {
        handler(payload);
      } catch (error) {
        this.#dispatchError(event, error);
      }
    }
  }

  #dispatchError(event, error) {
    const handlers = this.#handlers.get('error');
    if (!handlers || handlers.size === 0) return;
    for (const handler of [...handlers]) {
      try {
        handler({ event, error });
      } catch {
        // Un listener del canal "error" tampoco debe romper el flujo.
      }
    }
  }
}
