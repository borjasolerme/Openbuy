import type { ApprovalEvent, DecisionEvent } from '@openbuy/merchant';
import { claimLoad, recordAttempt, updateAttempt } from './attempts.server';
import { paymentFromDecision } from './payment-details';
import { type Account, listAccounts, listEvents } from './platform';
import { DEMO_STORE, storeIdForEmail } from './stores';

/**
 * Put a decision reported by an account's SDK in that account's attempt log,
 * which the Globe and Activity tabs share. Every stage is logged; only
 * checkouts are drawn on the globe and counted in the totals (isCheckout).
 */
export function recordOnGlobe(account: Account, event: DecisionEvent): void {
  const payment = paymentFromDecision(event, account.id);
  recordAttempt({
    ...payment,
    storeId: storeIdForEmail(account.email),
    // Without a location, the request is drawn as coming from the store's own city.
    from: payment.from ?? { city: 'Unknown location', country: DEMO_STORE.country, lat: DEMO_STORE.lat, lon: DEMO_STORE.lon },
  });
}

/** The person answered (or didn't): update that attempt on the globe. */
export function recordApprovalOnGlobe(account: Account, event: ApprovalEvent): void {
  updateAttempt(storeIdForEmail(account.email), (attempt) => attempt.attemptId === event.attemptId, { approval: event.status });
}

/**
 * The attempt log is kept in memory, so it is empty after a restart. Before a
 * store's log is first read, or first written to, refill it from the events
 * its account's SDK reported, which the platform keeps on disk. Oldest first,
 * so each answer from the person lands on its attempt.
 */
export function loadAttempts(storeId: string): void {
  if (!claimLoad(storeId)) return;
  const account = listAccounts().find((a) => storeIdForEmail(a.email) === storeId);
  if (!account) return;
  for (const event of [...listEvents(account.id, 500)].reverse()) {
    if (event.type === 'decision') recordOnGlobe(account, event);
    else recordApprovalOnGlobe(account, event);
  }
}

/** The same, for an account that is about to report an event: call it before the event is stored. */
export const loadAttemptsOf = (account: Account) => loadAttempts(storeIdForEmail(account.email));
