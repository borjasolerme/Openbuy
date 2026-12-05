import { clientIp, handleCheckout } from '@/lib/checkout';
import { storeFor } from '@/lib/demo-route';

// Stands in for an AI agent, for the dashboard's "Try it" buttons: it sends the
// same checkout request an agent would, signed (Web Bot Auth) or unsigned.
export async function POST(request: Request, context: RouteContext<'/api/demo-store/[accountId]/agent'>) {
  const found = await storeFor(request, (await context.params).accountId);
  if (found instanceof Response) return found;
  const { productId, signed } = (await request.json().catch(() => ({}))) as { productId?: string; signed?: boolean };
  const checkout = new Request(new URL(`${found.basePath}/checkout`, request.url), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': clientIp(request) },
    body: JSON.stringify({ productId }),
  });
  return handleCheckout(found.store, signed ? await found.store.agent.sign(checkout) : checkout, found.basePath);
}
