/**
 * @typedef {Object} StorageAdapter
 * @property {(key: string) => string | null | Promise<string | null>} getItem
 *   Devuelve el estado serializado, o null si no existe.
 *   NOTA: el carrito restaura el estado de forma síncrona en el constructor,
 *   por lo que `getItem` debe devolver el valor directamente (no una Promise).
 * @property {(key: string, value: string) => void | Promise<void>} setItem
 *   Guarda el estado serializado. Puede ser asíncrono.
 * @property {(key: string) => void | Promise<void>} removeItem
 *   Elimina el estado persistido. Puede ser asíncrono.
 */

/**
 * Adaptador en memoria. Útil en tests, SSR o entornos sin localStorage.
 */
export class InMemoryStorageAdapter {
  #data = new Map();

  getItem(key) {
    return this.#data.get(key) ?? null;
  }

  setItem(key, value) {
    this.#data.set(key, String(value));
  }

  removeItem(key) {
    this.#data.delete(key);
  }
}

/**
 * Adaptador para `localStorage` del navegador.
 * @example
 * const cart = new Cart({ storage: new LocalStorageAdapter(), storageKey: 'cart:tienda' });
 */
export class LocalStorageAdapter {
  #backing;

  constructor(backing = globalThis.localStorage) {
    if (!backing || typeof backing.getItem !== 'function') {
      throw new TypeError('LocalStorageAdapter requiere un objeto compatible con localStorage');
    }
    this.#backing = backing;
  }

  getItem(key) {
    return this.#backing.getItem(key);
  }

  setItem(key, value) {
    this.#backing.setItem(key, String(value));
  }

  removeItem(key) {
    this.#backing.removeItem(key);
  }
}
