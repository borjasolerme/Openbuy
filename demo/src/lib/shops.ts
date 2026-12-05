import type { Product } from './products';

/**
 * The stores the agent on /agent can shop at. Each one uses the SDK like a
 * real store would and takes the money through a real sandbox: the Open Bank
 * Project (bank transfer) or Stripe test mode (card). All are connected to the
 * demo account, so what the agent buys shows up in its dashboard.
 *
 * Prices are in cents (EUR) and spread around the default guardrails: up to
 * €300 pays at once, €300–500 needs the person's OK, above €500 is blocked.
 */
export interface Shop {
  id: string;
  name: string;
  rail: 'obp' | 'stripe';
  /** One line for people and the agent: what it sells. */
  sells: string;
  products: Product[];
}

export const SHOPS: Shop[] = [
  {
    id: 'northwind-books',
    name: 'Northwind Books',
    rail: 'obp',
    sells: 'Books, from paperbacks to rare first editions',
    products: [
      { id: 'paperback-novel', name: 'Paperback novel', price: 1_800 },
      { id: 'cookbook', name: 'Mediterranean cookbook', price: 3_500 },
      { id: 'art-collection', name: 'Illustrated art collection (5 volumes)', price: 32_000 },
      { id: 'first-edition', name: 'Signed first edition', price: 78_000 },
    ],
  },
  {
    id: 'volt-electronics',
    name: 'Volt Electronics',
    rail: 'stripe',
    sells: 'Electronics and accessories',
    products: [
      { id: 'usb-c-cable', name: 'USB-C cable', price: 1_500 },
      { id: 'keyboard', name: 'Mechanical keyboard', price: 12_000 },
      { id: 'headphones', name: 'Noise-cancelling headphones', price: 34_000 },
      { id: 'camera', name: 'Mirrorless camera', price: 65_000 },
    ],
  },
  {
    id: 'green-market',
    name: 'Green Market',
    rail: 'obp',
    sells: 'Groceries delivered to your door',
    products: [
      { id: 'coffee-beans', name: 'Coffee beans, 1 kg', price: 2_800 },
      { id: 'vegetable-box', name: 'Weekly vegetable box', price: 4_500 },
      { id: 'olive-oil', name: 'Extra virgin olive oil, 5 L', price: 6_000 },
    ],
  },
  {
    id: 'trailhead-outdoor',
    name: 'Trailhead Outdoor',
    rail: 'stripe',
    sells: 'Outdoor and camping gear',
    products: [
      { id: 'water-bottle', name: 'Insulated water bottle', price: 2_500 },
      { id: 'hiking-boots', name: 'Hiking boots', price: 18_000 },
      { id: 'tent', name: 'Two-person tent', price: 42_000 },
      { id: 'mountain-bike', name: 'Mountain bike', price: 120_000 },
    ],
  },
];

export const shopById = (id: string) => SHOPS.find((shop) => shop.id === id);

export const RAIL_LABEL: Record<Shop['rail'], string> = {
  obp: 'Bank transfer (Open Bank Project sandbox)',
  stripe: 'Card (Stripe test mode)',
};
