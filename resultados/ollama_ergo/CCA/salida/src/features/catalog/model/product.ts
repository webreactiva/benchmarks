export interface Product {
  id: string;
  name: string;
  category: string;
  description: string;
  priceCents: number;
  stock: number;
  image: string;
  badge?: string;
}