import type { Attempt } from './attempts';
import { storeCity } from './cities';
import { paymentFromDecision } from './payment-details';
import type { Account, StoredEvent } from './platform';

/** The SDK's default time for the person to answer. An approval nobody answered is not reported, so it is worked out here. */
const APPROVAL_TIMEOUT_MS = 10 * 60_000;

/**
 * The attempts in a list of reported events, newest first, for the Globe and
 * Activity tabs. Each decision is one attempt (its id comes from the event's
 * row, so it is stable); the person's answer updates the attempt it belongs to.
 * Events must be oldest first, so the latest answer wins.
 */
export function attemptsFromEvents(account: Account, events: readonly StoredEvent[]): Attempt[] {
  const city = storeCity(account.profile.city);
  const byAttemptId = new Map<string, Attempt>();
  for (const { id, event } of events) {
    if (event.type === 'decision') {
      const payment = paymentFromDecision(event);
      byAttemptId.set(event.attemptId, {
        ...payment,
        id: `att_${id}`,
        storeId: account.id,
        // Without a location, the request is drawn as coming from the store's own city.
        from: payment.from ?? { city: 'Unknown location', country: city.country, lat: city.lat, lon: city.lon },
      });
    } else {
      const attempt = byAttemptId.get(event.attemptId);
      if (attempt) attempt.approval = event.status;
    }
  }
  const expiredBefore = Date.now() - APPROVAL_TIMEOUT_MS;
  return [...byAttemptId.values()]
    .sort((a, b) => b.at - a.at)
    .map((attempt) => (attempt.approval === 'pending' && attempt.at < expiredBefore ? { ...attempt, approval: 'expired' as const } : attempt));
}
