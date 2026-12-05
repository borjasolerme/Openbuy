import type { Decision } from '@openbuy/merchant';

/** Where the money moved: what the receipt and the chat show. */
export interface Payment {
  provider: 'simulated' | 'obp' | 'stripe';
  /** The provider's id: OBP transaction request id, Stripe PaymentIntent id. */
  ref: string;
  /** The provider's status, e.g. COMPLETED (OBP) or succeeded / requires_capture (Stripe). */
  status: string;
  /** Where the store owner sees it in the provider's dashboard. Never sent to the shopper: they cannot open it. */
  url?: string;
  /** The provider's own receipt for the customer, when it has one (Stripe's hosted receipt). */
  receiptUrl?: string;
}

/**
 * How a demo store takes the money once the SDK says yes. The SDK decides;
 * the rail only pays. A store calls `pay` for an allowed checkout, and for
 * one that needs the person's OK it can `hold` first, then `pay` on Yes or
 * `release` on No.
 */
export interface PaymentRail {
  id: Payment['provider'];
  /** Shown to people: "Open Bank Project sandbox", "Stripe test mode". */
  label: string;
  /** How the shopper would say they paid: "bank transfer", "card". */
  paidWith: string;
  /** Null when the rail can be used, else what is missing (e.g. an env var). */
  missingSetup(): string | null;
  /** Reserve the money while the person decides. Rails without holds leave it out. */
  hold?(decision: Decision): Promise<Payment>;
  /** Take the money. `held` is what `hold` returned, if it ran. */
  pay(decision: Decision, held?: Payment): Promise<Payment>;
  /** Give a hold back: the person said No, or did not answer in time. */
  release?(held: Payment): Promise<void>;
}

/** The person-facing name of what is bought, for bank statements and dashboards. */
export const paymentDescription = (decision: Decision, merchant: string) =>
  `${merchant}: ${decision.intent.description ?? 'Checkout'} (Openbuy ${decision.attemptId.slice(0, 8)})`;
