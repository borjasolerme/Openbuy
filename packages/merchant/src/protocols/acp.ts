import type { Mandate, PaymentCredential } from '../model.ts';

/**
 * ACP (Agentic Commerce Protocol, OpenAI + Stripe), spec version 2026-04-17.
 *
 * The agent drives checkout through `POST /checkout_sessions`,
 * `/checkout_sessions/{id}` and `/checkout_sessions/{id}/complete`, sending
 * `API-Version` and, on every POST, `Idempotency-Key`. On complete it passes a
 * payment credential such as a Stripe Shared Payment Token (`spt_…`).
 *
 * `evaluate` enforces the parts every ACP request must follow: a supported
 * `API-Version`, an `Idempotency-Key` on POST, keys scoped per endpoint, and
 * ACP's error shape on rejection. ACP's own `Signature` header (not RFC 9421)
 * is not verified. Not implemented: order webhooks and the 409 answer while
 * the first request with a key is still in flight.
 */
export interface AcpRequestInfo {
  apiVersion: string;
  /** Session id from the path, absent on create. */
  sessionId?: string;
  /** Which operation the path names. */
  operation: 'create' | 'update' | 'complete' | 'cancel' | 'retrieve';
  /** Required by ACP on every POST. */
  idempotencyKey?: string;
  payment?: PaymentCredential;
}

type Obj = Record<string, unknown>;
const isObj = (value: unknown): value is Obj => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Recognize an ACP checkout request and pull out what the checks need. */
export function readAcpRequest(request: Request, body: unknown): AcpRequestInfo | undefined {
  // The path is what marks a request as ACP: `evaluate` rejects one without a supported API-Version.
  const apiVersion = request.headers.get('api-version') ?? '';
  const match = /\/checkout_sessions(?:\/([^/]+))?(?:\/(complete|cancel))?\/?$/.exec(new URL(request.url).pathname);
  if (!match) return undefined;

  const [, sessionId, action] = match;
  const operation =
    request.method === 'GET'
      ? 'retrieve'
      : action === 'complete' || action === 'cancel'
        ? action
        : sessionId
          ? 'update'
          : 'create';

  const info: AcpRequestInfo = { apiVersion, operation };
  if (sessionId) info.sessionId = sessionId;
  const idempotencyKey = request.headers.get('idempotency-key');
  if (idempotencyKey) info.idempotencyKey = idempotencyKey;

  // complete: { payment_data: { instrument: { credential: { type: "spt", token: "spt_…" } } } }
  const paymentData = isObj(body) ? body.payment_data : undefined;
  const instrument = isObj(paymentData) ? paymentData.instrument : undefined;
  const credential = isObj(instrument) ? instrument.credential : undefined;
  if (isObj(credential) && typeof credential.token === 'string') {
    info.payment = { type: credential.type === 'spt' ? 'stripe_spt' : 'network_token', token: credential.token };
  }
  return info;
}

/**
 * The spending limit of an ACP delegated payment
 * (`allowance` in the delegate-payment request), as a mandate.
 */
export function mandateFromAcpAllowance(allowance: {
  max_amount: number;
  currency: string;
  expires_at?: string;
  merchant_id?: string;
  checkout_session_id?: string;
}): Mandate {
  const mandate: Mandate = {
    source: 'acp',
    kind: 'allowance',
    perPurchaseMax: allowance.max_amount,
    currency: allowance.currency,
    verified: false,
  };
  if (allowance.expires_at) mandate.expiresAt = allowance.expires_at;
  if (allowance.merchant_id) mandate.merchants = [allowance.merchant_id];
  if (allowance.checkout_session_id) mandate.id = allowance.checkout_session_id;
  return mandate;
}

/**
 * The usage limits of a Stripe Shared Payment Token, as a mandate. Pass the
 * token object you retrieved from Stripe with your secret key; because Stripe
 * returned it, the mandate counts as verified.
 */
export function mandateFromStripeSpt(token: {
  id?: string;
  usage_limits?: { max_amount?: number; currency?: string; expires_at?: number };
}): Mandate {
  const limits = token.usage_limits ?? {};
  const mandate: Mandate = { source: 'stripe-spt', kind: 'usage_limits', verified: true };
  if (token.id) mandate.id = token.id;
  if (limits.max_amount !== undefined) mandate.perPurchaseMax = limits.max_amount;
  if (limits.currency) mandate.currency = limits.currency;
  if (limits.expires_at !== undefined) mandate.expiresAt = new Date(limits.expires_at * 1000).toISOString();
  return mandate;
}
