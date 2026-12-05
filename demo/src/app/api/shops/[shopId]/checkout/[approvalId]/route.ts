import { approvalStatusResponse } from '@/lib/checkout';
import { shopFor } from '@/lib/demo-route';

// The agent polls here after a 202: 202 while pending, 200 once approved and paid, 402 if declined or expired.
export async function GET(request: Request, context: RouteContext<'/api/shops/[shopId]/checkout/[approvalId]'>) {
  const { shopId, approvalId } = await context.params;
  const found = await shopFor(request, shopId);
  return found instanceof Response ? found : approvalStatusResponse(found.store, approvalId);
}
