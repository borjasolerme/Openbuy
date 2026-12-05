import type { Approval } from './approvals.ts';
import type { Buyer, CheckResult, Decision, RequestLocation } from './model.ts';
import { definePolicy, type Policy, type PolicyInput } from './policy.ts';

/**
 * The link to an Openbuy account. With an API key, the SDK:
 * - reads the account's guardrails, set in the Openbuy dashboard, and
 * - reports each decision and approval, so they appear in that dashboard.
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

export function toDecisionEvent(decision: Decision): DecisionEvent {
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
    ...(intent.description ? { description: intent.description } : {}),
    ...(decision.location ? { location: decision.location } : {}),
    ...(decision.buyer ? { buyer: decision.buyer } : {}),
    checks: decision.checks,
  };
}

export interface Account {
  /** The account's guardrails, refreshed when older than `refreshMs`. Undefined until the first successful read. */
  policy(): Promise<Policy | undefined>;
  /** The store name set in the account (from the last policy read), if any. */
  storeName(): string | undefined;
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
  let fetchedAt = -Infinity;
  let inFlight: Promise<void> | undefined;

  const refresh = async () => {
    try {
      const response = await deps.fetch(`${endpoint}/api/v1/policy`, {
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.ok) {
        // The account's store profile rides along with the guardrails.
        const { store, ...input } = (await response.json()) as PolicyInput & { store?: { name?: unknown } };
        policy = definePolicy(input);
        const name = typeof store?.name === 'string' ? store.name.trim() : '';
        storeName = name || undefined;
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
