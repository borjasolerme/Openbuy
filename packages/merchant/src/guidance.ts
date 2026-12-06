import type { Approval } from './approvals.ts';
import type { Decision, RejectCode } from './model.ts';

/**
 * What the seller tells the agent about a decision, so the agent can tell the
 * person what happened and do the right thing next, instead of guessing from
 * a status code.
 *
 * It is written for the agent to read and relay. It says only what the
 * decision's reason already says: no internal score and no other customer's data.
 */
export interface AgentGuidance {
  /** One or two plain sentences the agent can show the person as they are. */
  message: string;
  /** What the agent should do now. */
  action:
    | 'proceed' // nothing in the way: the seller takes the payment
    | 'wait_for_approval' // the person must say yes; then poll
    | 'ask_person' // only the person can unblock this (a new authorization, or buying it themselves)
    | 'retry_later' // the same request can work after a while
    | 'fix_request' // the agent sent something wrong; the person can't help
    | 'stop'; // this seller will not accept this purchase from this agent
  /** The next step in one sentence, for the agent. */
  next: string;
  /** Whether sending the same request again can succeed. */
  can_retry: boolean;
}

const guide = (action: AgentGuidance['action'], message: string, next: string, can_retry = false): AgentGuidance => ({
  message,
  action,
  next,
  can_retry,
});

const BUY_DIRECTLY = 'Tell the person. They can buy it themselves on the seller’s site, or pick something else.';
const TECHNICAL = 'The problem is in how the request was sent, and has nothing to do with the person’s payment.';

/** Guidance per refusal. `reason` is the decision's own sentence, e.g. "650.00 EUR is above the 500.00 EUR limit". */
const REJECTED: Record<RejectCode, (reason: string) => AgentGuidance> = {
  rate_limited: () =>
    guide('retry_later', 'The seller is getting too many purchase attempts from this agent right now.', 'Wait a few minutes, then try once.', true),
  missing_api_version: (r) => guide('fix_request', `The seller could not process the request. ${TECHNICAL}`, `Fix the request: ${r}.`),
  unsupported_api_version: (r) => guide('fix_request', `The seller could not process the request. ${TECHNICAL}`, `Fix the request: ${r}.`),
  idempotency_key_required: (r) => guide('fix_request', `The seller could not process the request. ${TECHNICAL}`, `Fix the request: ${r}.`),
  idempotency_conflict: (r) =>
    guide('fix_request', `The seller could not process the request. ${TECHNICAL}`, `Use a new Idempotency-Key for a different purchase: ${r}.`),
  body_binding_mismatch: (r) => guide('fix_request', `The seller could not process the request. ${TECHNICAL}`, `Fix the request: ${r}.`),
  invalid_signature: () =>
    guide('fix_request', 'The seller could not confirm which agent is buying.', 'Sign the request again with a current key and timestamp, then retry.'),
  replayed_signature: () =>
    guide('fix_request', 'The seller could not confirm which agent is buying.', 'Sign a fresh request: a signature can be used once.'),
  untrusted_agent: () =>
    guide('stop', 'This seller does not know this agent, so it will not take its purchases.', BUY_DIRECTLY),
  signature_required: () =>
    guide('stop', 'This seller only sells to agents that prove who they are.', BUY_DIRECTLY),
  tag_not_allowed: (r) => guide('fix_request', 'The seller could not accept how the agent identified itself for a payment.', `${r}.`),
  agent_blocked: () => guide('stop', 'This seller does not accept purchases from this agent.', BUY_DIRECTLY),
  currency_not_accepted: (r) => guide('fix_request', `The seller does not sell in this currency. ${r}.`, 'Use a currency the seller accepts.'),
  over_limit: (r) => guide('ask_person', `The seller does not let an agent make this purchase: ${r}.`, BUY_DIRECTLY),
  daily_limit: (r) =>
    guide('retry_later', `This agent has reached what the seller lets it spend today: ${r}.`, 'Try again tomorrow, or tell the person so they can buy it themselves.', true),
  monthly_limit: (r) =>
    guide('retry_later', `This agent has reached what the seller lets it spend this month: ${r}.`, 'Try again next month, or tell the person so they can buy it themselves.', true),
  mandate_exceeded: (r) =>
    guide('ask_person', `This purchase is more than the person authorized: ${r}.`, 'Ask the person for a new authorization that covers this amount.'),
  mandate_expired: () =>
    guide('ask_person', 'The person’s authorization for this agent has expired.', 'Ask the person to authorize the purchase again.'),
  mandate_currency_mismatch: (r) =>
    guide('ask_person', `The person’s authorization does not cover this currency: ${r}.`, 'Ask the person for an authorization in the seller’s currency.'),
  mandate_invalid: () =>
    guide('ask_person', 'The seller could not verify the person’s authorization for this agent.', 'Ask the person to authorize the purchase again.'),
  mandate_merchant_mismatch: () =>
    guide('ask_person', 'The person’s authorization is for a different seller.', 'Ask the person to authorize a purchase at this seller.'),
  declined_by_review: () =>
    guide('ask_person', 'The seller’s checks did not accept this purchase from an agent.', BUY_DIRECTLY),
};

/**
 * Guidance for a decision: put it in your response to the agent.
 * `rejectResponse` already does.
 *
 * @example
 * if (decision.outcome === 'needs_approval') {
 *   return Response.json({ status: 'needs_approval', guidance: guidanceFor(decision) }, { status: 202 });
 * }
 */
export function guidanceFor(decision: Decision): AgentGuidance {
  switch (decision.outcome) {
    case 'allow':
      return guide('proceed', 'The seller accepted the purchase.', 'Nothing to do: the seller takes the payment.');
    case 'needs_approval':
      return guide(
        'wait_for_approval',
        `The seller needs the person’s OK before paying: ${decision.reason}.`,
        'Ask the person to approve the payment, then check the approval. Nothing is charged until they say yes.',
      );
    case 'reject':
      return REJECTED[decision.code](decision.reason);
  }
}

/** Guidance for an approval the agent is polling. `approvalResponse` already includes it. */
export function approvalGuidance(approval: Approval): AgentGuidance {
  switch (approval.status) {
    case 'pending':
      return guide(
        'wait_for_approval',
        'The seller is still waiting for the person’s OK.',
        `Ask the person to approve, then check again. The request expires at ${approval.expiresAt}.`,
      );
    case 'approved':
      return guide('proceed', 'The person approved the payment.', 'Nothing to do: the seller takes the payment.');
    case 'declined':
      return guide('stop', 'The person declined the payment. Nothing was charged.', 'Do not retry unless the person asks for it.');
    case 'expired':
      return guide(
        'ask_person',
        'The person did not answer in time, so the payment was cancelled. Nothing was charged.',
        'If the person still wants it, start the purchase again.',
      );
  }
}
