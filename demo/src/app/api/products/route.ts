import { PRODUCTS } from '@/lib/products';

// Stage "browse" (check 3).
export async function GET() {
  return Response.json({ products: PRODUCTS });
}
