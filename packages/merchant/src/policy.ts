import type { Mandate, RejectCode } from './model.ts';
import type { ReviewCause } from './review.ts';

/**
 * The store's policy: how much to accept, and when to ask the person.
 *
 * It is plain data, so a decision depends only on the policy, the request and
 * what was already spent. The same inputs always give the same outcome.
 */

/** Limits for one kind of agent. Amounts are integers in minor units (cents). */
export interface AgentLimits {
  /** At or below this, the payment goes through without asking the person. */
  autoApproveMax: number;
  /** Above this, the purchase is blocked. Between the two, the person must approve. Absent: nothing is blocked by price. */
  blockAbove?: number;
  /** Most the agent may spend per calendar month (UTC). Absent: no monthly limit. */
  monthlyLimit?: number;
  /** Most the agent may spend per day (UTC). Absent: no daily limit. */
  dailyLimit?: number;
  /** Ask the person for every purchase, whatever the amount. */
  alwaysAsk?: boolean;
}

export interface RateLimitOptions {
  /** Checkout attempts allowed inside the window. */
  max: number;
  windowMs: number;
  /** How long the client stays blocked after exceeding `max`. */
  blockMs: number;
}

export interface Policy {
  /** Your label for this set of rules. Written on every decision and receipt. */
  version: string;
  /** Agents whose signature verified. */
  verified: AgentLimits;
  /** Agents that sent no signature. `'block'` refuses their checkouts with 401. */
  unknown: AgentLimits | 'block';
  /**
   * Limits for one trusted agent, by its `name`, replacing `verified` for it.
   * `'block'` refuses that agent's checkouts with 403.
   */
  agents: Readonly<Record<string, AgentLimits | 'block'>>;
  /** Currencies you sell in (ISO 4217). `'any'` skips the check. */
  currencies: readonly string[] | 'any';
  /** How long the person has to answer an approval request. */
  approvalTimeoutMs: number;
  /**
   * A request with a fake or expired signature that is only browsing or
   * filling a cart: `'allow'` keeps the catalogue and cart open (the checkout
   * is still refused with 401); `'reject'` refuses it everywhere.
   */
  badSignatureWhileBrowsing: 'allow' | 'reject';
  /** Check 1. `false` turns the rate limit off. */
  rateLimit: RateLimitOptions | false;
}

/**
 * Limits as you write them: leave a field out to keep the default, or set it
 * to `null` to remove that guardrail (e.g. `monthlyLimit: null`).
 */
export type AgentLimitsInput = {
  autoApproveMax?: number;
  blockAbove?: number | null;
  monthlyLimit?: number | null;
  dailyLimit?: number | null;
  alwaysAsk?: boolean;
};

/**
 * What you pass to `definePolicy`: every field is optional and falls back to
 * the default. It is plain JSON, so it can be stored or sent over HTTP.
 */
export type PolicyInput = {
  version?: string;
  verified?: AgentLimitsInput;
  unknown?: AgentLimitsInput | 'block';
  agents?: Readonly<Record<string, AgentLimitsInput | 'block'>>;
  currencies?: readonly string[] | 'any';
  approvalTimeoutMs?: number;
  badSignatureWhileBrowsing?: 'allow' | 'reject';
  rateLimit?: Partial<RateLimitOptions> | false;
};

/** Amount in minor units from a major-unit number: `money(300)` → 30000 (€300.00). */
export function money(major: number): number {
  const minor = Math.round(major * 100);
  if (!Number.isSafeInteger(minor) || minor < 0) throw new RangeError(`money: ${major} is not a valid amount`);
  return minor;
}

const DEFAULTS: Policy = {
  version: '1',
  // ≤ €300 pays at once, €300–500 needs the person's OK, > €500 blocked, €1,000 per month.
  verified: { autoApproveMax: 30_000, blockAbove: 50_000, monthlyLimit: 100_000 },
  // No signature: never paid without asking, blocked above €300, €300 per month.
  unknown: { autoApproveMax: 0, blockAbove: 30_000, monthlyLimit: 30_000 },
  agents: {},
  currencies: 'any',
  // The agent gets 402 if the person says No or doesn't answer in 10 minutes.
  approvalTimeoutMs: 10 * 60_000,
  badSignatureWhileBrowsing: 'allow',
  // More than 5 checkout attempts in 10 s → 429, then blocked for 60 s.
  rateLimit: { max: 5, windowMs: 10_000, blockMs: 60_000 },
};

/** Merge limits over a base: `null` removes a guardrail, a missing field keeps the base. */
function mergeLimits(base: AgentLimits, input: AgentLimitsInput = {}): AgentLimits {
  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(input)) {
    if (value === null) delete merged[key];
    else if (value !== undefined) merged[key] = value;
  }
  return merged as unknown as AgentLimits;
}

function assertLimits(name: string, limits: AgentLimits): void {
  for (const key of ['autoApproveMax', 'blockAbove', 'monthlyLimit', 'dailyLimit'] as const) {
    const value = limits[key];
    if (value !== undefined && (!Number.isSafeInteger(value) || value < 0)) {
      throw new TypeError(`policy.${name}.${key} must be a non-negative integer in minor units`);
    }
  }
  if (limits.alwaysAsk !== undefined && typeof limits.alwaysAsk !== 'boolean') {
    throw new TypeError(`policy.${name}.alwaysAsk must be true or false`);
  }
  if (limits.blockAbove !== undefined && limits.autoApproveMax > limits.blockAbove) {
    throw new RangeError(`policy.${name}.autoApproveMax cannot be above blockAbove`);
  }
}

const positive = (name: string, value: number) => {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`policy.${name} must be a positive number`);
};

/**
 * Build a validated, frozen policy from your settings.
 *
 * @example
 * const policy = definePolicy({
 *   version: '2026-12',
 *   verified: { autoApproveMax: money(300), blockAbove: money(500), monthlyLimit: money(1000) },
 *   unknown: 'block',
 *   agents: { 'chatgpt.com': { autoApproveMax: money(100) } },
 *   currencies: ['EUR'],
 * });
 *
 * Passing a policy this function already built returns it unchanged. To send
 * a policy as JSON and build it again elsewhere, use `policyToInput` first, so
 * guardrails you removed stay removed.
 *
 * @throws {TypeError | RangeError} when a value is not usable.
 */
export function definePolicy(input: PolicyInput | Policy = {}): Policy {
  // A policy this function already built is returned as it is.
  if (defined.has(input)) return input as Policy;
  return build(input as PolicyInput);
}

/** Policies built by `definePolicy`, so passing one back in is a no-op. */
const defined = new WeakSet<object>();

function build(input: PolicyInput): Policy {
  const verified = mergeLimits(DEFAULTS.verified, input.verified);
  const unknown = input.unknown === 'block' ? 'block' : mergeLimits(DEFAULTS.unknown as AgentLimits, input.unknown);
  // Stored already merged over `verified`, so each agent's entry is its complete limits.
  const agents: Record<string, AgentLimits | 'block'> = {};
  for (const [name, override] of Object.entries(input.agents ?? {})) {
    agents[name] = override === 'block' ? 'block' : mergeLimits(verified, override);
  }
  const policy: Policy = {
    version: input.version ?? DEFAULTS.version,
    verified,
    unknown,
    agents,
    currencies:
      input.currencies === undefined || input.currencies === 'any'
        ? 'any'
        : input.currencies.map((currency) => currency.toUpperCase()),
    approvalTimeoutMs: input.approvalTimeoutMs ?? DEFAULTS.approvalTimeoutMs,
    badSignatureWhileBrowsing: input.badSignatureWhileBrowsing ?? DEFAULTS.badSignatureWhileBrowsing,
    rateLimit: input.rateLimit === false ? false : { ...(DEFAULTS.rateLimit as RateLimitOptions), ...input.rateLimit },
  };

  if (!policy.version) throw new TypeError('policy.version cannot be empty');
  assertLimits('verified', verified);
  if (unknown !== 'block') assertLimits('unknown', unknown);
  for (const [name, limits] of Object.entries(agents)) {
    if (limits !== 'block') assertLimits(`agents[${JSON.stringify(name)}]`, limits);
  }
  if (policy.currencies !== 'any' && !policy.currencies.every((c) => /^[A-Z]{3}$/.test(c))) {
    throw new TypeError('policy.currencies must be ISO 4217 codes, e.g. ["EUR"]');
  }
  if (policy.badSignatureWhileBrowsing !== 'allow' && policy.badSignatureWhileBrowsing !== 'reject') {
    throw new TypeError('policy.badSignatureWhileBrowsing must be "allow" or "reject"');
  }
  positive('approvalTimeoutMs', policy.approvalTimeoutMs);
  if (policy.rateLimit !== false) {
    positive('rateLimit.max', policy.rateLimit.max);
    positive('rateLimit.windowMs', policy.rateLimit.windowMs);
    positive('rateLimit.blockMs', policy.rateLimit.blockMs);
  }

  defined.add(policy);
  return deepFreeze(policy);
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

/** The policy used when you configure nothing. */
export const DEFAULT_POLICY: Policy = definePolicy();

/** Everything check 4 needs to know. No clock, no network, no storage. */
export interface CheckoutFacts {
  /** `verified`: the signature verified. `unknown`: no signature was sent. */
  agent: 'verified' | 'unknown';
  /** The trusted agent's name, to apply `policy.agents` overrides. */
  agentName?: string;
  /** Price in minor units. */
  amount: number;
  /** ISO 4217. */
  currency: string;
  /** Already spent by this agent this month and today, in minor units. Default 0. */
  spentThisMonth?: number;
  spentToday?: number;
  /** Mandates present. Each can only make the limits stricter. */
  mandates?: readonly Mandate[];
  /** Names a mandate may use for this store. */
  merchantNames?: readonly string[];
  /** Time used to expire mandates, in milliseconds. Default: mandates are not expired. */
  nowMs?: number;
}

export type CheckoutRuling = {
  /** The limits that applied, after overrides and mandates. Absent when the agent is blocked outright. */
  limits?: AgentLimits;
} & (
  | { outcome: 'allow'; detail: string }
  | { outcome: 'needs_approval'; reason: string; cause: ReviewCause }
  | { outcome: 'reject'; status: 401 | 403; code: RejectCode; reason: string }
);

const fmt = (amount: number, currency: string) => `${(amount / 100).toFixed(2)} ${currency}`;

/** The stricter of two optional limits. */
const lower = (a: number | undefined, b: number | undefined): number | undefined =>
  a === undefined ? b : b === undefined ? a : Math.min(a, b);

/**
 * Check 4, as a pure function: given the policy and the facts of a checkout,
 * should the store allow it, ask the person, or reject it?
 *
 * `evaluate()` uses it. Call it directly to preview or test your policy.
 *
 * @example
 * decideCheckout(policy, { agent: 'verified', amount: money(340), currency: 'EUR' });
 * // → { outcome: 'needs_approval', reason: '340.00 EUR is above the 300.00 EUR auto-approve limit', limits: {…} }
 */
export function decideCheckout(policy: Policy, facts: CheckoutFacts): CheckoutRuling {
  const currency = facts.currency.toUpperCase();
  const { amount } = facts;
  const reject = (status: 401 | 403, code: RejectCode, reason: string, limits?: AgentLimits): CheckoutRuling => ({
    outcome: 'reject',
    status,
    code,
    reason,
    ...(limits ? { limits } : {}),
  });

  if (policy.currencies !== 'any' && !policy.currencies.includes(currency)) {
    return reject(403, 'currency_not_accepted', `${currency} is not accepted (${policy.currencies.join(', ')})`);
  }

  // Which limits apply to this agent?
  let limits: AgentLimits;
  if (facts.agent === 'unknown') {
    if (policy.unknown === 'block') return reject(401, 'signature_required', 'Unsigned agents cannot check out here');
    limits = policy.unknown;
  } else {
    const own = facts.agentName === undefined ? undefined : policy.agents[facts.agentName];
    if (own === 'block') return reject(403, 'agent_blocked', `${facts.agentName} is blocked by the store's policy`);
    limits = own ?? policy.verified;
  }

  // Mandates: the effective limit is the minimum of the store's limits and every mandate.
  const merchantNames = (facts.merchantNames ?? []).map((name) => name.toLowerCase());
  for (const mandate of facts.mandates ?? []) {
    const label = `${mandate.source} mandate${mandate.kind ? ` (${mandate.kind})` : ''}`;
    if (mandate.expiresAt !== undefined && facts.nowMs !== undefined && Date.parse(mandate.expiresAt) <= facts.nowMs) {
      return reject(403, 'mandate_expired', `The ${label} has expired`, limits);
    }
    if (mandate.merchants && !mandate.merchants.some((name) => merchantNames.includes(name.toLowerCase()))) {
      return reject(403, 'mandate_merchant_mismatch', `The ${label} does not cover this store`, limits);
    }
    const hasAmount = mandate.perPurchaseMax !== undefined || mandate.totalMax !== undefined;
    if (hasAmount && mandate.currency !== undefined && mandate.currency.toUpperCase() !== currency) {
      return reject(403, 'mandate_currency_mismatch', `The ${label} is in ${mandate.currency}, not ${currency}`, limits);
    }
    if (mandate.perPurchaseMax !== undefined && amount > mandate.perPurchaseMax) {
      return reject(
        403,
        'mandate_exceeded',
        `${fmt(amount, currency)} is above the ${fmt(mandate.perPurchaseMax, currency)} the ${label} allows`,
        limits,
      );
    }
    const blockAbove = lower(limits.blockAbove, mandate.perPurchaseMax);
    const monthlyLimit = lower(limits.monthlyLimit, mandate.totalMax);
    limits = {
      ...limits,
      autoApproveMax: Math.min(limits.autoApproveMax, mandate.perPurchaseMax ?? Infinity),
      ...(blockAbove === undefined ? {} : { blockAbove }),
      ...(monthlyLimit === undefined ? {} : { monthlyLimit }),
    };
  }

  if (limits.blockAbove !== undefined && amount > limits.blockAbove) {
    return reject(403, 'over_limit', `${fmt(amount, currency)} is above the ${fmt(limits.blockAbove, currency)} limit`, limits);
  }
  const month = (facts.spentThisMonth ?? 0) + amount;
  if (limits.monthlyLimit !== undefined && month > limits.monthlyLimit) {
    return reject(
      403,
      'monthly_limit',
      `${fmt(month, currency)} this month would pass the ${fmt(limits.monthlyLimit, currency)} monthly limit`,
      limits,
    );
  }
  const day = (facts.spentToday ?? 0) + amount;
  if (limits.dailyLimit !== undefined && day > limits.dailyLimit) {
    return reject(
      403,
      'daily_limit',
      `${fmt(day, currency)} today would pass the ${fmt(limits.dailyLimit, currency)} daily limit`,
      limits,
    );
  }

  if (facts.agent === 'unknown') {
    return { outcome: 'needs_approval', reason: 'Unknown agent: the person must approve', cause: 'unknown_agent', limits };
  }
  if (limits.alwaysAsk) {
    return { outcome: 'needs_approval', reason: 'The policy asks the person for every purchase', cause: 'always_ask', limits };
  }
  if (amount > limits.autoApproveMax) {
    return {
      outcome: 'needs_approval',
      reason: `${fmt(amount, currency)} is above the ${fmt(limits.autoApproveMax, currency)} auto-approve limit`,
      cause: 'amount',
      limits,
    };
  }
  return { outcome: 'allow', detail: `${fmt(amount, currency)} is within the auto-approve limit`, limits };
}

const asMoney = (minor: number) => `money(${Number.isInteger(minor / 100) ? minor / 100 : (minor / 100).toFixed(2)})`;
const asMs = (ms: number) => (ms % 60_000 === 0 ? `${ms / 60_000} * 60_000` : ms.toLocaleString('en-US').replace(/,/g, '_'));

function limitsToCode(limits: AgentLimits | 'block', indent: string): string {
  if (limits === 'block') return "'block'";
  const lines = [
    `autoApproveMax: ${asMoney(limits.autoApproveMax)},`,
    // `null` states that a guardrail is off, so the default does not come back.
    `blockAbove: ${limits.blockAbove === undefined ? 'null' : asMoney(limits.blockAbove)},`,
    `monthlyLimit: ${limits.monthlyLimit === undefined ? 'null' : asMoney(limits.monthlyLimit)},`,
    ...(limits.dailyLimit === undefined ? [] : [`dailyLimit: ${asMoney(limits.dailyLimit)},`]),
    ...(limits.alwaysAsk === undefined ? [] : [`alwaysAsk: ${limits.alwaysAsk},`]),
  ];
  return `{\n${lines.map((line) => `${indent}  ${line}`).join('\n')}\n${indent}}`;
}

/**
 * The TypeScript that recreates a policy, ready to paste into your code.
 * Running it gives a policy equal to the one passed in.
 *
 * @example
 * console.log(policyToCode(openbuy.policy));
 */
export function policyToCode(policy: Policy): string {
  const agents = Object.entries(policy.agents);
  const lines = [
    `version: ${JSON.stringify(policy.version)},`,
    `verified: ${limitsToCode(policy.verified, '  ')},`,
    `unknown: ${limitsToCode(policy.unknown, '  ')},`,
    ...(agents.length === 0
      ? []
      : [
          `agents: {\n${agents
            .map(([name, limits]) => `    ${JSON.stringify(name)}: ${limitsToCode(limits, '    ')},`)
            .join('\n')}\n  },`,
        ]),
    `currencies: ${policy.currencies === 'any' ? "'any'" : JSON.stringify(policy.currencies)},`,
    `approvalTimeoutMs: ${asMs(policy.approvalTimeoutMs)},`,
    `badSignatureWhileBrowsing: '${policy.badSignatureWhileBrowsing}',`,
    policy.rateLimit === false
      ? 'rateLimit: false,'
      : `rateLimit: { max: ${policy.rateLimit.max}, windowMs: ${asMs(policy.rateLimit.windowMs)}, blockMs: ${asMs(policy.rateLimit.blockMs)} },`,
  ];
  return [
    "import { definePolicy, money } from '@openbuy/merchant';",
    '',
    'export const policy = definePolicy({',
    ...lines.map((line) => `  ${line}`),
    '});',
    '',
  ].join('\n');
}

/**
 * A policy as the plain JSON `definePolicy` accepts, with `null` for the
 * guardrails that are off. Use it to store a policy or send it over HTTP.
 */
export function policyToInput(policy: Policy): PolicyInput {
  const limits = (value: AgentLimits | 'block'): AgentLimitsInput | 'block' =>
    value === 'block'
      ? 'block'
      : {
          autoApproveMax: value.autoApproveMax,
          blockAbove: value.blockAbove ?? null,
          monthlyLimit: value.monthlyLimit ?? null,
          dailyLimit: value.dailyLimit ?? null,
          // Kept only when set, so an agent's explicit `false` still overrides a `true` on `verified`.
          ...(value.alwaysAsk === undefined ? {} : { alwaysAsk: value.alwaysAsk }),
        };
  return {
    version: policy.version,
    verified: limits(policy.verified) as AgentLimitsInput,
    unknown: limits(policy.unknown),
    agents: Object.fromEntries(Object.entries(policy.agents).map(([name, value]) => [name, limits(value)])),
    currencies: policy.currencies,
    approvalTimeoutMs: policy.approvalTimeoutMs,
    badSignatureWhileBrowsing: policy.badSignatureWhileBrowsing,
    rateLimit: policy.rateLimit,
  };
}
