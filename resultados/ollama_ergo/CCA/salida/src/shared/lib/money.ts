const currencyFormatter = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
});

export function formatMoney(cents: number): string {
  return currencyFormatter.format(cents / 100);
}