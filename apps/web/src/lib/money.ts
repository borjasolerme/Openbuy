/** An amount in minor units (cents) as money: 34000 → "€340.00". */
export function formatMoney(minor: number, currency = 'EUR', options: { wholeUnits?: boolean } = {}): string {
  return new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency,
    ...(options.wholeUnits ? { maximumFractionDigits: 0 } : {}),
  }).format(minor / 100);
}
