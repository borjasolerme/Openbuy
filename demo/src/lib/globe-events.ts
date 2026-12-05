import type { ApprovalEvent, DecisionEvent } from '@openbuy/merchant';
import type { Outcome } from './attempts';
import { recordAttempt, updateAttempt } from './attempts.server';
import type { Account } from './platform';
import { DEMO_STORE, storeIdForEmail } from './stores';

/** The globe's outcome for a decision: 403 is a limit (blocked); 401, 422 and 429 are refusals. */
function outcomeOf(event: DecisionEvent): Outcome {
  if (event.outcome === 'allow') return 'paid';
  if (event.outcome === 'needs_approval') return 'needs_approval';
  return event.status === 403 ? 'blocked' : 'rejected';
}

/**
 * Put a checkout decision reported by an account's SDK on that account's
 * globe. Browsing and cart requests are not purchases, so they are left out.
 */
export function recordOnGlobe(account: Account, event: DecisionEvent): void {
  if (event.stage !== 'checkout' || event.amount === undefined) return;
  const outcome = outcomeOf(event);
  recordAttempt({
    storeId: storeIdForEmail(account.email),
    at: Date.parse(event.at) || Date.now(),
    agent: event.agent,
    agentOrigin: event.agentOrigin ?? null,
    verified: event.agentStatus === 'verified',
    productName: event.description ?? 'Checkout',
    amount: event.amount,
    outcome,
    status: event.status ?? (outcome === 'paid' ? 200 : 202),
    reason: event.reason ?? 'Within the guardrails',
    attemptId: event.attemptId,
    ...(event.buyer ? { buyer: event.buyer } : {}),
    ...(event.protocol ? { protocol: event.protocol } : {}),
    policyVersion: event.policyVersion,
    ...(event.code ? { code: event.code } : {}),
    ...(event.checks ? { checks: event.checks } : {}),
    ...(outcome === 'needs_approval' ? { approval: 'pending' as const } : {}),
    // The receipt exists once paid (at once, or after the person's Yes).
    receiptUrl: `/api/demo-store/${encodeURIComponent(account.id)}/receipts/${encodeURIComponent(event.attemptId)}`,
    // Without a location, the request is drawn as coming from the store's own city.
    from: event.location
      ? { city: event.location.city ?? event.location.country, country: event.location.country, lat: event.location.lat, lon: event.location.lon }
      : { city: 'Unknown location', country: DEMO_STORE.country, lat: DEMO_STORE.lat, lon: DEMO_STORE.lon },
  });
}

/** The person answered (or didn't): update that attempt on the globe. */
export function recordApprovalOnGlobe(account: Account, event: ApprovalEvent): void {
  updateAttempt(storeIdForEmail(account.email), (attempt) => attempt.attemptId === event.attemptId, { approval: event.status });
}
