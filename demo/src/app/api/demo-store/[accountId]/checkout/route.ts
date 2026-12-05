import { handleCheckout } from '@/lib/checkout';
import { storeFor } from '@/lib/demo-route';

// The demo store's checkout: POST { productId }. Answers 200, 202 (ask the person), 400, 401, 403, 422 or 429.
export async function POST(request: Request, context: RouteContext<'/api/demo-store/[accountId]/checkout'>) {
  const found = await storeFor(request, (await context.params).accountId);
  return found instanceof Response ? found : handleCheckout(found.store, request, found.basePath);
}
