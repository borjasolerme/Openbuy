import { errorResponse } from '@/lib/platform';
import { RAIL_LABEL, shopById } from '@/lib/shops';

// A store's catalogue (stage "browse"). Prices in cents (EUR).
export async function GET(_request: Request, context: RouteContext<'/api/shops/[shopId]/products'>) {
  const shop = shopById((await context.params).shopId);
  if (!shop) return errorResponse(404, 'unknown_shop', 'No such store');
  return Response.json({ shop: shop.name, pays_with: RAIL_LABEL[shop.rail], currency: 'EUR', products: shop.products });
}
