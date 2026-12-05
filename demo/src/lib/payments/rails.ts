import Stripe from 'stripe';
import { createObpClient, obpConfigFromEnv, sandboxTransfer, type ObpClient } from './obp-client';
import { paymentDescription, type Payment, type PaymentRail } from './types';

/** No money moves: the account demo store the CLI agent uses. */
export const simulatedRail: PaymentRail = {
  id: 'simulated',
  label: 'Simulated',
  paidWith: 'a simulated payment',
  missingSetup: () => null,
  pay: async (decision) => ({ provider: 'simulated', ref: `simulated_${decision.attemptId.slice(0, 8)}`, status: 'succeeded' }),
};

// ---------------------------------------------------------------------------
// Stripe (test mode): a card payment with a PaymentIntent.
// Allowed → charged at once. Needs the person's OK → the card is authorized
// (a hold, capture_method: manual), captured on Yes, cancelled on No.
// ---------------------------------------------------------------------------

let stripeClient: Stripe | undefined;

function stripeSetupProblem(): string | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return 'Stripe is not set up: add STRIPE_SECRET_KEY (sk_test_…) to demo/.env.local';
  if (!/^(sk|rk)_test_/.test(key)) return 'The demo only uses Stripe test mode: STRIPE_SECRET_KEY must start with sk_test_ or rk_test_';
  return null;
}

export function stripe(): Stripe {
  const problem = stripeSetupProblem();
  if (problem) throw new Error(problem);
  return (stripeClient ??= new Stripe(process.env.STRIPE_SECRET_KEY!, { appInfo: { name: 'Openbuy demo', url: 'https://openbuy.dev' } }));
}

const stripePayment = (intent: Stripe.PaymentIntent): Payment => {
  // Once charged, Stripe hosts a receipt the customer can open (the charge is expanded below).
  const charge = typeof intent.latest_charge === 'object' ? intent.latest_charge : null;
  return {
    provider: 'stripe',
    ref: intent.id,
    status: intent.status,
    url: `https://dashboard.stripe.com/test/payments/${intent.id}`,
    ...(charge?.receipt_url ? { receiptUrl: charge.receipt_url } : {}),
  };
};

function createStripeIntent(decision: Parameters<PaymentRail['pay']>[0], merchant: string, capture: 'automatic' | 'manual') {
  return stripe().paymentIntents.create(
    {
      amount: decision.intent.amount ?? 0,
      currency: decision.intent.currency.toLowerCase(),
      // Stripe's test Visa card: the shopper's saved card in this demo.
      payment_method: 'pm_card_visa',
      // Server-side confirm with a saved card: nothing can redirect the shopper.
      automatic_payment_methods: { enabled: true, allow_redirects: 'never' },
      confirm: true,
      capture_method: capture,
      description: paymentDescription(decision, merchant),
      expand: ['latest_charge'],
      metadata: {
        openbuy_attempt_id: decision.attemptId,
        openbuy_agent: decision.agent.status === 'verified' ? decision.agent.name : 'unverified',
      },
    },
    // One PaymentIntent per checkout attempt, even if the store retries.
    { idempotencyKey: `openbuy-${capture}-${decision.attemptId}` },
  );
}

export function stripeRail(merchant: string): PaymentRail {
  return {
    id: 'stripe',
    label: 'Stripe test mode',
    paidWith: 'card',
    missingSetup: stripeSetupProblem,
    hold: async (decision) => stripePayment(await createStripeIntent(decision, merchant, 'manual')),
    pay: async (decision, held) =>
      stripePayment(
        held
          ? await stripe().paymentIntents.capture(held.ref, { expand: ['latest_charge'] }, { idempotencyKey: `openbuy-capture-${decision.attemptId}` })
          : await createStripeIntent(decision, merchant, 'automatic'),
      ),
    release: async (held) => {
      await stripe().paymentIntents.cancel(held.ref, { cancellation_reason: 'abandoned' });
    },
  };
}

// ---------------------------------------------------------------------------
// Open Bank Project (sandbox): a bank transfer from the shopper's account to
// the store's, both at the demo bank `npm run obp:setup` created. A bank
// transfer has no hold: on "needs the person's OK" nothing moves until Yes.
// ---------------------------------------------------------------------------

let obpClient: ObpClient | undefined;

function obpSetupProblem(): string | null {
  const config = obpConfigFromEnv();
  if (typeof config === 'string') return config;
  const missing = ['OBP_BANK_ID', 'OBP_SHOPPER_ACCOUNT_ID', 'OBP_STORE_ACCOUNT_ID'].filter((name) => !process.env[name]);
  return missing.length > 0 ? `Run \`npm run obp:setup -w demo\` first: ${missing.join(', ')} missing in demo/.env.local` : null;
}

export function obpRail(merchant: string): PaymentRail {
  return {
    id: 'obp',
    label: 'Open Bank Project sandbox',
    paidWith: 'bank transfer',
    missingSetup: obpSetupProblem,
    pay: async (decision) => {
      const problem = obpSetupProblem();
      if (problem) throw new Error(problem);
      obpClient ??= createObpClient(obpConfigFromEnv() as Exclude<ReturnType<typeof obpConfigFromEnv>, string>);
      const bankId = process.env.OBP_BANK_ID!;
      const request = await sandboxTransfer(obpClient, {
        bankId,
        fromAccountId: process.env.OBP_SHOPPER_ACCOUNT_ID!,
        toAccountId: process.env.OBP_STORE_ACCOUNT_ID!,
        cents: decision.intent.amount ?? 0,
        description: paymentDescription(decision, merchant),
      });
      return { provider: 'obp', ref: request.id, status: request.status };
    },
  };
}
