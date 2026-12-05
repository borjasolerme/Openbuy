import { clientIp, handleCheckout } from '@/lib/checkout';
import { getDemo } from '@/lib/openbuy';

// Stands in for an AI agent, for the store page's buttons: it sends the same
// POST /api/checkout an agent would, signed (Web Bot Auth) or unsigned.
export async function POST(request: Request) {
  const { productId, signed } = (await request.json().catch(() => ({}))) as { productId?: string; signed?: boolean };
  const checkout = new Request(new URL('/api/checkout', request.url), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': clientIp(request) },
    body: JSON.stringify({ productId }),
  });
  const { agent } = await getDemo();
  return handleCheckout(signed ? await agent.sign(checkout) : checkout);
}
