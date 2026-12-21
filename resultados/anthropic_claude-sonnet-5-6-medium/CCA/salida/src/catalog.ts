// Puerto hacia el catálogo. El precio SIEMPRE sale de aquí, nunca del cliente.
export interface Product {
  id: string;
  name: string;
  /** Céntimos enteros: nunca usar coma flotante para dinero. */
  unitPriceCents: number;
}

export interface ProductCatalog {
  getMany(ids: string[]): Promise<Map<string, Product>>;
}

/** Implementación de ejemplo. Sustituir por el servicio de catálogo real. */
export class StaticCatalog implements ProductCatalog {
  private readonly products: Map<string, Product>;

  constructor(products: Product[] = SAMPLE_PRODUCTS) {
    this.products = new Map(products.map((p) => [p.id, p]));
  }

  async getMany(ids: string[]): Promise<Map<string, Product>> {
    const found = new Map<string, Product>();
    for (const id of ids) {
      const product = this.products.get(id);
      if (product) found.set(id, product);
    }
    return found;
  }
}

export const SAMPLE_PRODUCTS: Product[] = [
  { id: 'sku-cafe', name: 'Café en grano 1 kg', unitPriceCents: 1450 },
  { id: 'sku-taza', name: 'Taza de cerámica', unitPriceCents: 890 },
  { id: 'sku-molinillo', name: 'Molinillo manual', unitPriceCents: 3999 },
];
