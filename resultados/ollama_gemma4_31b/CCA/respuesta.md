Para implementar un carrito de la compra escalable, seguiré los principios de **Clean Architecture** y el **Patrón de Diseño Strategy** (para permitir diferentes métodos de almacenamiento y cálculo de descuentos).

Implementaré el sistema en **TypeScript**, separando la lógica de negocio (dominio) de la persistencia (infraestructura).

### Estructura del Proyecto
```text
.
├── src/
│   ├── domain/          # Reglas de negocio (Entidades e Interfaces)
│   │   ├── product.ts
│   │   ├── cart-item.ts
│   │   └── cart.ts
│   ├── infrastructure/  # Implementaciones concretas (Almacenamiento)
│   │   └── storage/
│   │       ├── storage-interface.ts
│   │       ├── memory-storage.ts
│   │       └── local-storage.ts
│   └── index.ts         # Punto de entrada y ejemplo de uso
└── package.json
```

Voy a comenzar creando los archivos.

---

He implementado un carrito de la compra escalable siguiendo los principios de **Clean Architecture**. El código ha sido organizado para que sea fácil de extender y mantener.

### Detalles de la implementación:

1.  **Capa de Dominio (`src/domain/`)**:
    *   Contiene las reglas de negocio puras.
    *   `Product` y `CartItem`: Definiciones básicas de datos.
    *   `Cart` (Interfaz): Define el comportamiento esperado de cualquier carrito, asegurando que el sistema no dependa de una implementación concreta.
    *   `ShoppingCart`: Implementación de la lógica de negocio (añadir, quitar, actualizar y calcular totales).

2.  **Capa de Infraestructura (`src/infrastructure/`)**:
    *   Contiene la lógica de persistencia.
    *   `ICartStorage`: Interfaz para el almacenamiento. Esto permite cambiar el almacenamiento (por ejemplo, de Memoria a MongoDB, Redis o LocalStorage) sin tocar la lógica del carrito.
    *   `MemoryCartStorage`: Una implementación concreta que guarda los datos en memoria.

3.  **Escalabilidad y Flexibilidad**:
    *   **Desacoplamiento**: Gracias a las interfaces, puedes añadir nuevas funcionalidades (como un sistema de cupones o impuestos) creando nuevas clases que implementen las interfaces existentes.
    *   **Inyección de Dependencias**: En `src/index.ts` se muestra cómo se pueden inyectar diferentes implementaciones de almacenamiento.

### Archivos creados:
- `package.json`: Configuración del proyecto.
- `src/domain/product.ts`: Entidades de producto.
- `src/domain/cart.ts`: Interfaz del carrito.
- `src/domain/shopping-cart.ts`: Lógica de negocio del carrito.
- `src/infrastructure/storage/storage-interface.ts`: Interfaz de persistencia.
- `src/infrastructure/storage/memory-storage.ts`: Implementación de almacenamiento en memoria.
- `src/index.ts`: Ejemplo de ejecución y prueba.

Puedes ejecutar el ejemplo utilizando `ts-node src/index.ts` (si tienes el entorno configurado) o compilándolo con `tsc`.
