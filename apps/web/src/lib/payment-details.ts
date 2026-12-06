import type { DecisionEvent } from '@openbuy/merchant';
import type { ApprovalStatus, Attempt, AttemptOrigin, Outcome } from './attempts';

/**
 * Everything the payment details panel shows. A globe attempt fits as is;
 * an SDK decision is mapped with `paymentFromDecision`. Browse and cart
 * decisions have no amount, and some requests have no location.
 */
export type PaymentDetail = Omit<Attempt, 'id' | 'storeId' | 'from'> & {
  from?: AttemptOrigin;
};

/** The dashboard's outcome for an SDK decision: 403 is a limit (blocked); 401, 422 and 429 are refusals. */
export function outcomeOf(event: Pick<DecisionEvent, 'outcome' | 'status'>): Outcome {
  if (event.outcome === 'allow') return 'paid';
  if (event.outcome === 'needs_approval') return 'needs_approval';
  return event.status === 403 ? 'blocked' : 'rejected';
}

/** An SDK decision (and the person's answer, if any) as a payment. Shared by the globe and the Activity log. */
export function paymentFromDecision(event: DecisionEvent, approval?: ApprovalStatus): PaymentDetail {
  const outcome = outcomeOf(event);
  return {
    at: Date.parse(event.at) || Date.now(),
    agent: event.agent,
    agentOrigin: event.agentOrigin ?? null,
    verified: event.agentStatus === 'verified',
    // An account can have several stores: say which one, next to what was bought.
    productName:
      (event.description ?? (event.stage === 'checkout' ? 'Checkout' : `${event.stage[0]?.toUpperCase()}${event.stage.slice(1)}`)) +
      (event.store ? ` · ${event.store}` : ''),
    ...(event.amount === undefined ? {} : { amount: event.amount }),
    currency: event.currency,
    stage: event.stage,
    outcome,
    status: event.status ?? (outcome === 'paid' ? 200 : 202),
    reason: event.reason ?? 'Within the guardrails',
    ...(event.location
      ? { from: { city: event.location.city ?? event.location.country, country: event.location.country, lat: event.location.lat, lon: event.location.lon } }
      : {}),
    attemptId: event.attemptId,
    ...(event.buyer ? { buyer: event.buyer } : {}),
    ...(event.protocol ? { protocol: event.protocol } : {}),
    policyVersion: event.policyVersion,
    ...(event.code ? { code: event.code } : {}),
    ...(event.checks ? { checks: event.checks } : {}),
    ...(outcome === 'needs_approval' ? { approval: approval ?? 'pending' } : {}),
  };
}

/** True once the money moved: a checkout paid at once, or approved by the person. */
export const isPaid = (payment: Pick<PaymentDetail, 'outcome' | 'approval' | 'stage'>) =>
  (payment.stage ?? 'checkout') === 'checkout' && (payment.outcome === 'paid' || payment.approval === 'approved');
