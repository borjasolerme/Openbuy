import type { Mandate, RejectCode } from './model.ts';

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
  /** Above this, the purchase is blocked. Between the two, the person must approve. */
  blockAbove: number;
  /** Most the agent may spend per calendar month (UTC). */
  monthlyLimit: number;
  /** Most the agent may spend per day (UTC). Default: no daily limit. */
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
   * Overrides for one trusted agent, by its `name`. Values replace the
   * `verified` limits; `'block'` refuses that agent's checkouts with 403.
   */
  agents: Readonly<Record<string, Partial<AgentLimits> | 'block'>>;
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
  /** Check 1. */
  rateLimit: RateLimitOptions;
}

/** What you pass to `definePolicy`: every field is optional and falls back to the default. */
export type PolicyInput = Partial<Omit<Policy, 'verified' | 'unknown'>> & {
  verified?: Partial<AgentLimits>;
  unknown?: Partial<AgentLimits> | 'block';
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

function assertLimits(name: string, limits: AgentLimits): void {
  for (const key of ['autoApproveMax', 'blockAbove', 'monthlyLimit', 'dailyLimit'] as const) {
    const value = limits[key];
    if (value !== undefined && (!Number.isSafeInteger(value) || value < 0)) {
      throw new TypeError(`policy.${name}.${key} must be a non-negative integer in minor units`);
    }
  }
  if (limits.autoApproveMax > limits.blockAbove) {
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
 * @throws {TypeError | RangeError} when a value is not usable.
 */
export function definePolicy(input: PolicyInput = {}): Policy {
  const verified = { ...DEFAULTS.verified, ...input.verified };
  const unknown =
    input.unknown === 'block' ? 'block' : { ...(DEFAULTS.unknown as AgentLimits), ...input.unknown };
  const policy: Policy = {
    version: input.version ?? DEFAULTS.version,
    verified,
    unknown,
    agents: { ...input.agents },
    currencies:
      input.currencies === undefined || input.currencies === 'any'
        ? 'any'
        : input.currencies.map((currency) => currency.toUpperCase()),
    approvalTimeoutMs: input.approvalTimeoutMs ?? DEFAULTS.approvalTimeoutMs,
    badSignatureWhileBrowsing: input.badSignatureWhileBrowsing ?? DEFAULTS.badSignatureWhileBrowsing,
    rateLimit: { ...DEFAULTS.rateLimit, ...input.rateLimit },
  };

  if (!policy.version) throw new TypeError('policy.version cannot be empty');
  assertLimits('verified', verified);
  if (unknown !== 'block') assertLimits('unknown', unknown);
  for (const [name, override] of Object.entries(policy.agents)) {
    if (override !== 'block') assertLimits(`agents[${JSON.stringify(name)}]`, { ...verified, ...override });
  }
  positive('approvalTimeoutMs', policy.approvalTimeoutMs);
  positive('rateLimit.max', policy.rateLimit.max);
  positive('rateLimit.windowMs', policy.rateLimit.windowMs);
  positive('rateLimit.blockMs', policy.rateLimit.blockMs);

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
  | { outcome: 'needs_approval'; reason: string }
  | { outcome: 'reject'; status: 401 | 403; code: RejectCode; reason: string }
);

const fmt = (amount: number, currency: string) => `${(amount / 100).toFixed(2)} ${currency}`;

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
    const override = facts.agentName === undefined ? undefined : policy.agents[facts.agentName];
    if (override === 'block') return reject(403, 'agent_blocked', `${facts.agentName} is blocked by the store's policy`);
    limits = { ...policy.verified, ...override };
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
    limits = {
      ...limits,
      autoApproveMax: Math.min(limits.autoApproveMax, mandate.perPurchaseMax ?? Infinity),
      blockAbove: Math.min(limits.blockAbove, mandate.perPurchaseMax ?? Infinity),
      monthlyLimit: Math.min(limits.monthlyLimit, mandate.totalMax ?? Infinity),
    };
  }

  if (amount > limits.blockAbove) {
    return reject(403, 'over_limit', `${fmt(amount, currency)} is above the ${fmt(limits.blockAbove, currency)} limit`, limits);
  }
  const month = (facts.spentThisMonth ?? 0) + amount;
  if (month > limits.monthlyLimit) {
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
    return { outcome: 'needs_approval', reason: 'Unknown agent: the person must approve', limits };
  }
  if (limits.alwaysAsk) {
    return { outcome: 'needs_approval', reason: 'The policy asks the person for every purchase', limits };
  }
  if (amount > limits.autoApproveMax) {
    return {
      outcome: 'needs_approval',
      reason: `${fmt(amount, currency)} is above the ${fmt(limits.autoApproveMax, currency)} auto-approve limit`,
      limits,
    };
  }
  return { outcome: 'allow', detail: `${fmt(amount, currency)} is within the auto-approve limit`, limits };
}
