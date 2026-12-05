import { approvalStatusResponse } from '@/lib/checkout';
import { storeFor } from '@/lib/demo-route';

// The agent polls here after a 202: 202 while pending, 200 once approved, 402 if declined or expired.
export async function GET(request: Request, context: RouteContext<'/api/demo-store/[accountId]/checkout/[approvalId]'>) {
  const { accountId, approvalId } = await context.params;
  const found = await storeFor(request, accountId);
  return found instanceof Response ? found : approvalStatusResponse(found.store, approvalId);
}
