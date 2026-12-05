import type Stripe from 'stripe';
import { getShopStore } from '@/lib/openbuy';
import { SHOPS } from '@/lib/shops';
import { stripe } from '@/lib/payments/rails';
import { errorResponse } from '@/lib/platform';

// Stripe's webhook for the card stores: `npm run stripe:listen -w @openbuy/demo` forwards test-mode events here.
// The checkout already knows the result synchronously; the webhook keeps the stored payment status
// current when Stripe changes it later (a capture, a cancel, an expired authorization).
export async function POST(request: Request, context: RouteContext<'/api/shops/[shopId]/webhook'>) {
  const { shopId } = await context.params;
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (SHOPS.find((s) => s.id === shopId)?.rail !== 'stripe' || !secret) {
    return errorResponse(404, 'no_webhook', 'Only the Stripe stores have a webhook');
  }

  let event: Stripe.Event;
  try {
    // The raw body: the signature is over the exact bytes Stripe sent.
    event = stripe().webhooks.constructEvent(await request.text(), request.headers.get('stripe-signature') ?? '', secret);
  } catch (error) {
    return errorResponse(400, 'bad_signature', error instanceof Error ? error.message : 'Bad signature');
  }

  if (event.type.startsWith('payment_intent.')) {
    const intent = event.data.object as Stripe.PaymentIntent;
    // One webhook endpoint per Stripe account receives every store's events: update whichever made it.
    for (const shop of SHOPS.filter((s) => s.rail === 'stripe')) {
      const store = await getShopStore(shop.id, new URL(request.url).origin)!;
      for (const payment of store.payments.values()) if (payment.ref === intent.id) payment.status = intent.status;
    }
    console.info(`[stripe] ${event.type} ${intent.id} → ${intent.status}`);
  }
  return Response.json({ received: true });
}
