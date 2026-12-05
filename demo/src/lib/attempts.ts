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
  /** Cents (EUR). */
  amount: number;
  outcome: Outcome;
  /** HTTP status the agent got. */
  status: number;
  reason: string;
  from: AttemptOrigin;
}

export const OUTCOMES: Outcome[] = ['paid', 'needs_approval', 'blocked', 'rejected'];

export const OUTCOME_LABEL: Record<Outcome, string> = {
  paid: 'Paid',
  needs_approval: 'Needs OK',
  blocked: 'Blocked',
  rejected: 'Rejected',
};

/** Server-sent event names on /api/stores/[storeId]/attempts/stream. */
export const STREAM_EVENT = { ready: 'ready', attempt: 'attempt' } as const;
