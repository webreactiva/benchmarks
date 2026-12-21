export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const cartNotFound = () => new AppError(404, 'CART_NOT_FOUND', 'El carrito no existe o ha caducado');
