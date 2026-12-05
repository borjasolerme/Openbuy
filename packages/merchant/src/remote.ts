import type { Approval } from './approvals.ts';
import type { Buyer, CheckResult, Decision, RequestLocation } from './model.ts';
import { definePolicy, type Policy, type PolicyInput } from './policy.ts';
import { REVIEW_MODES, type Reviewer, type ReviewMode, type ReviewResult } from './review.ts';

/**
 * The link to an Openbuy account. With an API key, the SDK:
 * - reads the account's guardrails and settings, set in the Openbuy dashboard,
 * - reports each decision and approval, so they appear in that dashboard, and
 * - when the review is switched on in Settings, asks Openbuy's decision model
 *   about the unclear cases (the SDK needs no model key of its own).
 *
 * It never sits in the way of a checkout: a slow or unreachable Openbuy only
 * means the last guardrails received (or the ones in your code) keep applying,
 * and a report that fails is dropped.
 */
export interface AccountOptions {
  /** The account's API key, from the dashboard. Keep it secret: it is a server-side key. */
  apiKey: string;
  /** Base URL of the Openbuy platform, e.g. "https://openbuy.example". */
  endpoint: string;
  /** How often to look for new guardrails. Default 60000 (one minute). */
  refreshMs?: number;
  /** How long to wait for Openbuy before going on without it. Default 2000. */
  timeoutMs?: number;
}

/** What is sent to the dashboard for one decision. Never a payment credential. */
export interface DecisionEvent {
  type: 'decision';
  attemptId: string;
  at: string;
  /** The store that decided: its `merchant` name. An account can have several stores. */
  store?: string;
  agent: string;
  agentStatus: Decision['agent']['status'];
  /** Host of the verified agent's Signature-Agent, e.g. "chatgpt.com". */
  agentOrigin?: string;
  protocol?: string;
  stage: Decision['intent']['stage'];
  amount?: number;
  currency: string;
  outcome: Decision['outcome'];
  status?: number;
  code?: string;
  reason?: string;
  policyVersion: string;
  /** What was being bought, from `evaluate`'s `description`. */
  description?: string;
  /** Where the request came from, from `evaluate`'s `location`. */
  location?: RequestLocation;
  /** Who the purchase is for: `evaluate`'s `buyer`, else the `buyer` the agent sent. */
  buyer?: Buyer;
  /** Each check that ran and what it found, in order: why the decision went this way. */
  checks?: CheckResult[];
  /** What the decision model answered, when the review ran. */
  review?: ReviewResult;
}

/** What is sent to the dashboard when the person answers (or doesn't). */
export interface ApprovalEvent {
  type: 'approval';
  attemptId: string;
  at: string;
  approvalId: string;
  status: Approval['status'];
}

export type AccountEvent = DecisionEvent | ApprovalEvent;

export function toDecisionEvent(decision: Decision, store?: string): DecisionEvent {
  const { agent, intent } = decision;
  return {
    type: 'decision',
    attemptId: decision.attemptId,
    at: decision.at,
    agent: agent.status === 'verified' ? agent.name : agent.status === 'unknown' ? 'Unknown agent' : 'Invalid signature',
    agentStatus: agent.status,
    ...(agent.status === 'verified' ? { protocol: agent.protocol } : {}),
    ...(agent.status === 'verified' && agent.origin ? { agentOrigin: new URL(agent.origin).host } : {}),
    stage: intent.stage,
    ...(intent.amount === undefined ? {} : { amount: intent.amount }),
    currency: intent.currency,
    outcome: decision.outcome,
    ...(decision.outcome === 'reject' ? { status: decision.status, code: decision.code } : {}),
    ...(decision.outcome === 'allow' ? {} : { reason: decision.reason }),
    policyVersion: decision.policyVersion,
    ...(store ? { store } : {}),
    ...(intent.description ? { description: intent.description } : {}),
    ...(decision.location ? { location: decision.location } : {}),
    ...(decision.buyer ? { buyer: decision.buyer } : {}),
    checks: decision.checks,
    ...(decision.review ? { review: decision.review } : {}),
  };
}

export interface Account {
  /** The account's guardrails, refreshed when older than `refreshMs`. Undefined until the first successful read. */
  policy(): Promise<Policy | undefined>;
  /** The store name set in the account (from the last policy read), if any. */
  storeName(): string | undefined;
  /** The review mode set in the account's Settings (from the last policy read), if any. */
  reviewMode(): ReviewMode | undefined;
  /** The note on what looks suspicious, set in the account's Settings (from the last policy read), if any. */
  reviewPolicy(): string | undefined;
  /** Ask Openbuy's decision model about one checkout. Throws when it can't answer. */
  review: Reviewer;
  /** Send an event to the dashboard. Fire and forget. */
  report(event: AccountEvent): void;
}

export function connectAccount(
  options: AccountOptions,
  deps: { fetch: typeof fetch; now: () => number },
): Account {
  const endpoint = options.endpoint.replace(/\/+$/, '');
  const refreshMs = options.refreshMs ?? 60_000;
  const timeoutMs = options.timeoutMs ?? 2_000;
  const headers = { authorization: `Bearer ${options.apiKey}`, 'content-type': 'application/json' };
  let policy: Policy | undefined;
  let storeName: string | undefined;
  let reviewMode: ReviewMode | undefined;
  let reviewPolicy: string | undefined;
  let fetchedAt = -Infinity;
  let inFlight: Promise<void> | undefined;

  const refresh = async () => {
    try {
      const response = await deps.fetch(`${endpoint}/api/v1/policy`, {
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.ok) {
        // The account's store profile and review setting ride along with the guardrails.
        const { store, review, ...input } = (await response.json()) as PolicyInput & {
          store?: { name?: unknown };
          review?: { mode?: unknown; policy?: unknown };
        };
        policy = definePolicy(input);
        const name = typeof store?.name === 'string' ? store.name.trim() : '';
        storeName = name || undefined;
        reviewMode = REVIEW_MODES.find((m) => m === review?.mode);
        reviewPolicy = typeof review?.policy === 'string' && review.policy.trim() ? review.policy.trim() : undefined;
      }
    } catch {
      // Unreachable, slow, or an unusable policy: keep the last one.
    } finally {
      fetchedAt = deps.now(); // wait a full interval before trying again, even after a failure
    }
  };

  return {
    async policy() {
      if (deps.now() - fetchedAt >= refreshMs) {
        inFlight ??= refresh().finally(() => (inFlight = undefined));
        await inFlight;
      }
      return policy;
    },
    storeName: () => storeName,
    reviewMode: () => reviewMode,
    reviewPolicy: () => reviewPolicy,
    async review(signals, { abortSignal }) {
      const response = await deps.fetch(`${endpoint}/api/v1/review`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ signals }),
        signal: abortSignal,
      });
      if (!response.ok) throw new Error(`Openbuy answered ${response.status}`);
      return (await response.json()) as ReturnType<Reviewer>;
    },
    report(event) {
      void deps
        .fetch(`${endpoint}/api/v1/events`, {
          method: 'POST',
          headers,
          body: JSON.stringify(event),
          signal: AbortSignal.timeout(timeoutMs),
        })
        .catch(() => {
          // Reporting is best effort: never let it affect a checkout.
        });
    },
  };
}
