import type { Product } from '../model/product';

export const products: Product[] = [
  {
    id: 'aurora-headphones',
    name: 'Aurora Headphones',
    category: 'Audio',
    description: 'Sonido envolvente, cancelación de ruido y 30 horas de batería.',
    priceCents: 12900,
    stock: 8,
    image:
      'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80',
    badge: 'Más vendido',
  },
  {
    id: 'pulse-smartwatch',
    name: 'Pulse Smartwatch',
    category: 'Wearables',
    description: 'Tu actividad, descanso y notificaciones en un diseño minimalista.',
    priceCents: 15900,
    stock: 4,
    image:
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80',
  },
  {
    id: 'type-keyboard',
    name: 'Type Mechanical',
    category: 'Workspace',
    description: 'Teclado inalámbrico compacto con switches táctiles y retroiluminación.',
    priceCents: 8900,
    stock: 5,
    image:
      'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=80',
    badge: 'Nuevo',
  },
  {
    id: 'wave-speaker',
    name: 'Wave Speaker',
    category: 'Audio',
    description: 'Un altavoz pequeño con graves profundos y resistencia al agua.',
    priceCents: 9900,
    stock: 3,
    image:
      'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=900&q=80',
  },
  {
    id: 'halo-lamp',
    name: 'Halo Desk Lamp',
    category: 'Hogar',
    description: 'Luz cálida regulable para crear tu rincón de concentración.',
    priceCents: 5900,
    stock: 6,
    image:
      'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=80',
  },
  {
    id: 'urban-backpack',
    name: 'Urban Backpack',
    category: 'Accesorios',
    description: 'Compartimento acolchado para portátil y tejido reciclado repelente.',
    priceCents: 7400,
    stock: 10,
    image:
      'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=80',
    badge: 'Eco',
  },
];