/**
 * Purchase attempts, as logged by the store (client-safe types and labels).
 * The in-memory log and the simulator live in attempts.server.ts.
 */

export type Outcome = 'paid' | 'needs_approval' | 'blocked' | 'rejected';

/** Where the agent's request came from (IP geolocation in production). */
export interface AttemptOrigin {
  city: string;
  /** ISO 3166-1 alpha-2, matches public/globe/countries.json. */
  country: string;
  lat: number;
  lon: number;
}

export type ApprovalStatus = 'pending' | 'approved' | 'declined' | 'expired';

/** One check the SDK ran on the request, and what it found. */
export interface AttemptCheck {
  check: string;
  passed: boolean;
  detail: string;
}

/** Who the purchase is for (claimed by the agent unless the store set it). */
export interface AttemptBuyer {
  name?: string;
  email?: string;
}

export interface Attempt {
  id: string;
  storeId: string;
  /** Epoch ms. */
  at: number;
  /** Display name of the agent. */
  agent: string;
  /** Signature-Agent origin, or null when the request was unsigned. */
  agentOrigin: string | null;
  verified: boolean;
  productName: string;
  /** Minor units (cents). Absent for browsing and cart requests. */
  amount?: number;
  currency?: string;
  /** browse, cart or checkout. Absent means checkout (simulated traffic). */
  stage?: 'browse' | 'cart' | 'checkout';
  outcome: Outcome;
  /** HTTP status the agent got. */
  status: number;
  reason: string;
  from: AttemptOrigin;
  /** The SDK's attempt id (receipts are keyed by it). Absent for simulated attempts. */
  attemptId?: string;
  buyer?: AttemptBuyer;
  /** Identity protocol of a verified agent, e.g. "web-bot-auth". */
  protocol?: string;
  /** Version of the guardrails that decided. */
  policyVersion?: string;
  /** Machine-readable reason of a refusal, e.g. "over_limit". */
  code?: string;
  /** The checks that ran, in order. */
  checks?: AttemptCheck[];
  /** For "needs OK" attempts: what the person answered. */
  approval?: ApprovalStatus;
  /** Signed receipt (JSON), once paid. */
  receiptUrl?: string;
  /** Everything logged for this transaction (JSON). Absent for simulated attempts. */
  logUrl?: string;
  /** True for the demo store's generated traffic. */
  simulated?: boolean;
}

export const OUTCOMES: Outcome[] = ['paid', 'needs_approval', 'blocked', 'rejected'];

/**
 * Where an attempt stands now. A purchase that needed the person's OK starts
 * as `needs_approval` and ends as `paid` (they said yes) or `rejected` (they
 * said no, or did not answer). The globe and the totals use this, so both
 * change when the answer arrives.
 */
export function currentOutcome(attempt: Pick<Attempt, 'outcome' | 'approval'>): Outcome {
  if (attempt.outcome !== 'needs_approval' || !attempt.approval || attempt.approval === 'pending') return attempt.outcome;
  return attempt.approval === 'approved' ? 'paid' : 'rejected';
}

/** A purchase (checkout with an amount): what the globe draws and the totals count. */
export const isCheckout = (attempt: Pick<Attempt, 'stage' | 'amount'>): attempt is Attempt & { amount: number } =>
  (attempt.stage ?? 'checkout') === 'checkout' && attempt.amount !== undefined;

export const OUTCOME_LABEL: Record<Outcome, string> = {
  paid: 'Paid',
  needs_approval: 'Needs OK',
  blocked: 'Blocked',
  rejected: 'Rejected',
};

/** Badge text for an attempt: an allowed browse or cart request is "Allowed", not "Paid". */
export function outcomeLabel(attempt: Pick<Attempt, 'outcome' | 'stage'>): string {
  const browsing = attempt.stage !== undefined && attempt.stage !== 'checkout';
  return browsing && attempt.outcome === 'paid' ? 'Allowed' : OUTCOME_LABEL[attempt.outcome];
}

export const APPROVAL_LABEL: Record<ApprovalStatus, string> = {
  pending: 'Waiting for the person',
  approved: 'Approved by the person',
  declined: 'Declined by the person',
  expired: 'No answer in 10 minutes',
};

export const CHECK_LABEL: Record<string, string> = {
  protocol: 'Protocol',
  rate_limit: 'Rate limit',
  idempotency: 'Idempotency',
  identity: 'Who is the agent',
  stage: 'Stage',
  rules: 'Guardrails',
  review: 'Review',
};

/** Server-sent event names on /api/stores/[storeId]/attempts/stream. */
export const STREAM_EVENT = { ready: 'ready', attempt: 'attempt' } as const;
