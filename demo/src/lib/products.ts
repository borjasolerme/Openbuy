/** Demo catalogue. Prices in cents (EUR); one product per rule outcome. */
export interface Product {
  id: string;
  name: string;
  price: number;
}

export const MERCHANT = 'Demo store';

export const PRODUCTS: Product[] = [
  { id: 'keyboard', name: 'Mechanical keyboard', price: 12_000 }, // ≤ €300: pays at once
  { id: 'headphones', name: 'Noise-cancelling headphones', price: 34_000 }, // €300–500: needs OK
  { id: 'camera', name: 'Mirrorless camera', price: 65_000 }, // > €500: blocked
];

export const formatEur = (cents: number) =>
  new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' }).format(cents / 100);
