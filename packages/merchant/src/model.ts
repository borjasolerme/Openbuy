/**
 * The unified model.
 *
 * Every protocol (Web Bot Auth, Visa TAP, Mastercard Agent Pay, ACP, AP2) is
 * translated into these types. The checks only read this model, so they never
 * need to know which protocol a request came from.
 *
 * Money is always an integer in minor units (cents).
 */
import type { ReviewResult } from './review.ts';
import type { AgentLimits } from './policy.ts';

/** Stage of the purchase (check 3). */
export type Stage = 'browse' | 'cart' | 'checkout';

/** Protocol that proved who the agent is. */
export type IdentityProtocol = 'web-bot-auth' | 'visa-tap' | 'mastercard-agent-pay' | 'ucp';

/** Card network an agent is registered with, when its key came from a network registry. */
export type Network = 'visa' | 'mastercard';

/** Why a request was rejected. Stable, safe to switch on. */
export type RejectCode =
  | 'rate_limited'
  | 'missing_api_version'
  | 'unsupported_api_version'
  | 'idempotency_key_required'
  | 'idempotency_conflict'
  | 'invalid_signature'
  | 'signature_required'
  | 'untrusted_agent'
  | 'replayed_signature'
  | 'body_binding_mismatch'
  | 'tag_not_allowed'
  | 'agent_blocked'
  | 'currency_not_accepted'
  | 'over_limit'
  | 'monthly_limit'
  | 'daily_limit'
  | 'mandate_exceeded'
  | 'mandate_expired'
  | 'mandate_currency_mismatch'
  | 'mandate_merchant_mismatch'
  | 'mandate_invalid'
  | 'declined_by_review';

/** Who is the agent? (check 2) */
export type AgentIdentity =
  | {
      status: 'verified';
      /** Display name from the trusted-agent entry, e.g. "chatgpt.com". */
      name: string;
      /** Signature-Agent origin, when the request carried one. */
      origin?: string;
      /** Key id from Signature-Input (JWK thumbprint for Web Bot Auth). */
      keyId: string;
      /**
       * Signature tag as its profile names it (lowercase), e.g. "web-bot-auth" or "agent-payer-auth".
       * A UCP signature has no tag: it is recorded as "ucp".
       */
      tag: string;
      protocol: IdentityProtocol;
      network?: Network;
      /** Nonce of the HTTP signature (also used to bind body objects). */
      nonce?: string;
    }
  | {
      /** No signature headers at all (e.g. Claude today). Not blocked: lower limits, always ask the person. */
      status: 'unknown';
    }
  | {
      /**
       * Signature headers present but not acceptable. Rejected with 401 at
       * checkout; while browsing, the policy decides (`badSignatureWhileBrowsing`).
       */
      status: 'invalid';
      code: Extract<RejectCode, 'invalid_signature' | 'untrusted_agent' | 'replayed_signature'>;
      reason: string;
    };

/**
 * What did the person authorize?
 *
 * A mandate can only make limits stricter: the effective limit is the minimum
 * of the store's rules and every mandate present.
 */
export interface Mandate {
  /** Where it came from. */
  source: 'ap2' | 'acp' | 'stripe-spt' | 'custom';
  /** Protocol-specific type, e.g. the AP2 `vct` ("mandate.payment.open.1"). */
  kind?: string;
  id?: string;
  /** Maximum for one purchase, in minor units. */
  perPurchaseMax?: number;
  /** Maximum total over the life of the mandate, in minor units. */
  totalMax?: number;
  /** ISO 4217 code. Compared case-insensitively. */
  currency?: string;
  /** ISO date after which the mandate is no longer valid. */
  expiresAt?: string;
  /** If set, the merchant must be one of these (name, domain or id). */
  merchants?: string[];
  /**
   * Whether the mandate's signatures were verified, back to an issuer the
   * store lists (`mandateIssuers`). Unverified mandates still only restrict.
   */
  verified: boolean;
  /** The listed issuer that signed it, when verified. */
  issuer?: string;
}

/** How is the checkout done? */
/**
 * Who the purchase is for: the agent's customer. Read from the request body
 * (ACP's `buyer`, or a plain `buyer: { name, email }`), unless the store passes
 * its own customer to `evaluate`. What the agent sends is a claim, not verified.
 */
export interface Buyer {
  name?: string;
  email?: string;
}

export interface CheckoutIntent {
  stage: Stage;
  /** Amount in minor units. Always supplied by the store, never read from the agent. */
  amount?: number;
  currency: string;
  /** Checkout protocol: ACP, UCP (carrying AP2 mandates), or the store's own endpoint. */
  protocol: 'acp' | 'ucp' | 'direct';
  sessionId?: string;
  idempotencyKey?: string;
  /** What is being bought, as the store described it. Shown in the dashboard. */
  description?: string;
}

/** Where an agent's request came from, e.g. from your CDN's IP geolocation. */
export interface RequestLocation {
  /** ISO 3166-1 alpha-2, e.g. "US". */
  country: string;
  city?: string;
  lat: number;
  lon: number;
}

/** What does the agent pay with? Passed through for the store to charge. */
export interface PaymentCredential {
  type: 'stripe_spt' | 'network_token' | 'ap2_payment_mandate';
  network?: Network;
  /** The credential itself. Never logged: see `explainDecision`. */
  token?: string;
}

/** One of the 5 checks, as recorded on the decision. */
export interface CheckResult {
  /**
   * The 5 checks, plus two that run before them: `protocol` (the request is
   * well-formed for its protocol) and `idempotency` (a repeated Idempotency-Key).
   */
  check: 'protocol' | 'rate_limit' | 'idempotency' | 'identity' | 'stage' | 'rules' | 'review';
  passed: boolean;
  detail: string;
}

interface DecisionBase {
  /** Unique id of this attempt. */
  attemptId: string;
  /** ISO time of the evaluation. */
  at: string;
  agent: AgentIdentity;
  intent: CheckoutIntent;
  /** `policy.version` of the rules that decided. */
  policyVersion: string;
  /** The limits that applied, after per-agent overrides and mandates. */
  limits: AgentLimits;
  mandates: Mandate[];
  /**
   * The bucket used for rate limiting and for an unknown agent's spend: your
   * `clientKey`, else the IP hash, else "anonymous".
   */
  client: string;
  /** Salted hash of the client IP, when `evaluate` was given `ip`. The IP itself is never kept. */
  ipHash?: string;
  /** Where the request came from, when `evaluate` was given `location`. */
  location?: RequestLocation;
  /**
   * True when this is the stored decision for a repeated `Idempotency-Key`.
   * Answer with what you answered the first time: do not charge again.
   */
  replayed?: true;
  payment?: PaymentCredential;
  /** Who the purchase is for, when the store or the agent said so. */
  buyer?: Buyer;
  checks: CheckResult[];
  /** What the decision model answered, when the review (check 5) ran. */
  review?: ReviewResult;
}

/**
 * Outcome of the 5 checks.
 * - `allow`: browse/cart, or a checkout a verified agent may pay at once
 * - `needs_approval`: the person must approve (grey zone, or an unknown agent)
 * - `reject`: 400 (the request breaks its protocol), 401 (identity), 403
 *   (limits, mandates, wrong tag, refused by the review), 422 (an Idempotency-Key reused for a
 *   different request) or 429 (rate limit)
 */
export type Decision =
  | (DecisionBase & { outcome: 'allow' })
  | (DecisionBase & { outcome: 'needs_approval'; reason: string })
  | (DecisionBase & {
      outcome: 'reject';
      status: 400 | 401 | 403 | 422 | 429;
      code: RejectCode;
      reason: string;
      /** Extra fields for the error response, e.g. ACP's `supported_versions`. */
      details?: Record<string, unknown>;
    });

export type RejectDecision = Extract<Decision, { outcome: 'reject' }>;
