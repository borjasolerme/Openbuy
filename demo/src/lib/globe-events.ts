import type { ApprovalEvent, DecisionEvent } from '@openbuy/merchant';
import { recordAttempt, updateAttempt } from './attempts.server';
import { paymentFromDecision } from './payment-details';
import type { Account } from './platform';
import { DEMO_STORE, storeIdForEmail } from './stores';

/**
 * Put a checkout decision reported by an account's SDK on that account's
 * globe. Browsing and cart requests are not purchases, so they are left out.
 */
export function recordOnGlobe(account: Account, event: DecisionEvent): void {
  if (event.stage !== 'checkout' || event.amount === undefined) return;
  const payment = paymentFromDecision(event, account.id);
  recordAttempt({
    ...payment,
    storeId: storeIdForEmail(account.email),
    amount: event.amount,
    // Without a location, the request is drawn as coming from the store's own city.
    from: payment.from ?? { city: 'Unknown location', country: DEMO_STORE.country, lat: DEMO_STORE.lat, lon: DEMO_STORE.lon },
  });
}

/** The person answered (or didn't): update that attempt on the globe. */
export function recordApprovalOnGlobe(account: Account, event: ApprovalEvent): void {
  updateAttempt(storeIdForEmail(account.email), (attempt) => attempt.attemptId === event.attemptId, { approval: event.status });
}
