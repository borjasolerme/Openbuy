import { handleCheckout } from '@/lib/checkout';
import { shopFor } from '@/lib/demo-route';

// A test shop's checkout: POST { productId }. The SDK decides; OBP or Stripe takes the money.
// Answers 200, 202 (ask the person), 400, 401, 403, 422, 429, 502 (payment failed) or 503 (not set up).
export async function POST(request: Request, context: RouteContext<'/api/shops/[shopId]/checkout'>) {
  const found = await shopFor(request, (await context.params).shopId);
  return found instanceof Response ? found : handleCheckout(found.store, request, found.basePath);
}
