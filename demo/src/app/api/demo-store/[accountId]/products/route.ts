import { PRODUCTS } from '@/lib/products';

// The demo store's catalogue (stage "browse"). The same for every account.
export async function GET() {
  return Response.json({ products: PRODUCTS });
}
