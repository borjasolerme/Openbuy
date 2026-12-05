import { approvalStatusResponse } from '@/lib/checkout';

// The agent polls here after a 202: 202 while pending, 200 once approved, 402 if declined or expired.
export async function GET(_request: Request, context: RouteContext<'/api/checkout/[id]'>) {
  const { id } = await context.params;
  return approvalStatusResponse(id);
}
