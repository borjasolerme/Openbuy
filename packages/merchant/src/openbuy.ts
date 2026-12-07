import { type Approval, approvalStatusAt } from './approvals.ts';
import type {
  AgentIdentity,
  Buyer,
  CheckResult,
  CheckoutIntent,
  Decision,
  Mandate,
  RejectCode,
  RejectDecision,
  RequestLocation,
  Stage,
} from './model.ts';
import { type AgentLimits, decideCheckout, definePolicy, type Policy, type PolicyInput } from './policy.ts';
import { guidanceFor } from './guidance.ts';
import type { MandateIssuer } from './protocols/ap2.ts';
import { readProtocols } from './protocols/index.ts';
import { type AccountOptions, connectAccount, toDecisionEvent } from './remote.ts';
import {
  checkVerdict,
  DEFAULT_REVIEW_TIMEOUT_MS,
  describeReview,
  type Reviewer,
  type ReviewOptions,
  type ReviewResult,
  type ReviewSignals,
  reviewSignals,
  reviewVerdict,
  type ReviewVerdict,
} from './review.ts';
import {
  buildDisputeEvidence,
  canonicalJson,
  type DisputeEvidence,
  issueReceipt,
  publicJwkOf,
  type ReceiptDetails,
  type SignedReceipt,
} from './receipt.ts';
import { KeyDirectory } from './signatures/directory.ts';
import { base64url } from './signatures/keys.ts';
import { DEFAULT_SIGNATURE_PROFILES, findSignatureProfile, type SignatureProfile } from './signatures/profiles.ts';
import { type TrustedAgent, verifyAgentSignature } from './signatures/verify.ts';
import { createMemoryStore, type OpenbuyStore } from './store.ts';

/** How long the decision for an `Idempotency-Key` is remembered. */
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export interface OpenbuyOptions {
  /** The store's name, written on decisions and receipts and matched against mandates. */
  merchant: string;
  /**
   * Connect to your Openbuy account: the guardrails set in the dashboard
   * apply here, and every decision appears in the dashboard. `policy` is then
   * only the fallback, used until the account's guardrails are first read.
   */
  account?: AccountOptions;
  /** Other names a mandate may use for this store (domain, merchant id). */
  merchantAliases?: readonly string[];
  /** Agents whose signatures are accepted. Signed requests from anyone else are rejected. */
  trustedAgents?: readonly TrustedAgent[];
  /**
   * Issuers whose AP2 mandates are verified: the wallets, credential providers
   * or agent providers you accept. A mandate chain from one of them that does
   * not verify is refused (`403 mandate_invalid`); one that does is marked
   * `verified`. Mandates from anyone else are still read, unverified, and can
   * only make limits stricter.
   */
  mandateIssuers?: readonly MandateIssuer[];
  /**
   * Your rules: how much to accept and when to ask the person. Pass settings
   * or the result of `definePolicy`. Default `DEFAULT_POLICY`.
   */
  policy?: PolicyInput | Policy;
  /** Currency of amounts when `evaluate` isn't told. Default "EUR". */
  currency?: string;
  /** ACP `API-Version` values your checkout implements. Default `["2026-04-17"]`. */
  acpVersions?: readonly string[];
  /** Extra or overridden signature tags, merged over `DEFAULT_SIGNATURE_PROFILES`. */
  signatureProfiles?: Readonly<Record<string, SignatureProfile>>;
  /** Tolerated clock difference with agents, in seconds. Default 10. */
  clockSkewSeconds?: number;
  /** Cache key directories for this long. Default 1 hour. */
  directoryCacheMs?: number;
  /** Allow `http://` key directories. Only for local development. */
  allowInsecureDirectories?: boolean;
  /**
   * Check 5: an optional decision model for the unclear cases, the ones the
   * rules would send to the person. Off by default. In `decide` mode it may
   * pay without asking or refuse, when it is sure; it never touches a
   * checkout the rules already allowed or blocked. See `ReviewOptions`.
   */
  review?: ReviewOptions;
  /** Ed25519 private JWK for signing receipts. Required by `issueReceipt`. */
  receiptSigningKey?: JsonWebKey;
  /**
   * Secret mixed into IP hashes, so they can't be reversed by guessing
   * addresses. Set it to keep hashes comparable across restarts and servers.
   * Default: a random value per process.
   */
  ipHashSalt?: string;
  /** Where limits, nonces, approvals and the attempt log live. Default: in memory. */
  store?: OpenbuyStore;
  /** Called with every new decision, e.g. to log it. Errors thrown here are ignored. */
  onDecision?: (decision: Decision) => void;
  /** Injectable for tests. */
  fetch?: typeof fetch;
  now?: () => number;
}

export interface EvaluateOptions {
  /**
   * Default: checkout when `amount` is passed. Otherwise from the path
   * (`…/checkout` → checkout, `…/cart` → cart, anything else → browse).
   */
  stage?: Stage;
  /**
   * Price in minor units. Required at the checkout stage, and passing it makes
   * the request a checkout. Always pass the store's own price: never an
   * amount taken from the agent's request.
   */
  amount?: number;
  currency?: string;
  /** Parsed JSON body, if the store already read it. Otherwise the SDK reads a clone of the request. */
  body?: unknown;
  /** Mandates the store obtained itself (e.g. `mandateFromStripeSpt`). */
  mandates?: readonly Mandate[];
  /** The client's IP. Kept only as a salted hash, which also rate-limits the client unless `clientKey` is set. */
  ip?: string;
  /** Who to rate-limit, if not the IP. Default: one shared bucket. */
  clientKey?: string;
  /** What is being bought, e.g. the product name. Shown in the dashboard. */
  description?: string;
  /** Where the request came from (your CDN's IP geolocation). Shown on the dashboard's globe. */
  location?: RequestLocation;
  /**
   * Your own customer, when you know who is signed in. Takes precedence over
   * the `buyer` the agent sends in the body. Shown on the dashboard.
   */
  buyer?: Buyer;
  abortSignal?: AbortSignal;
}

export interface Openbuy {
  /** The validated policy this client applies now. */
  readonly policy: Policy;
  /**
   * Replace the policy, e.g. from an admin screen. The settings are validated
   * first; if they are not usable, nothing changes and this throws. Requests
   * already being evaluated finish under the policy they started with. With an
   * `account`, the account's guardrails replace it again at the next refresh.
   *
   * @throws {TypeError | RangeError} when the settings are not usable.
   */
  updatePolicy(policy: PolicyInput | Policy): Policy;
  /**
   * Run the 5 checks on a request. Never throws for anything an agent sends:
   * bad signatures, limits and mandates come back as a `reject` decision.
   *
   * @throws {TypeError} for programming errors, such as a missing amount at checkout.
   */
  evaluate(request: Request, options?: EvaluateOptions): Promise<Decision>;
  /** Check 2 alone: who signed this request? */
  identify(request: Request, options?: { abortSignal?: AbortSignal }): Promise<AgentIdentity>;
  /**
   * Start asking the person about a `needs_approval` decision. The approval
   * expires after `policy.approvalTimeoutMs`.
   */
  requestApproval(decision: Decision): Promise<Approval>;
  /** Read an approval, with its status as of now (`expired` once the deadline passed). */
  getApproval(id: string): Promise<Approval | undefined>;
  /**
   * Record the person's answer. Answering an approval that is no longer
   * pending changes nothing and returns it as it is.
   */
  resolveApproval(id: string, answer: 'approved' | 'declined', options?: { method?: string }): Promise<Approval>;
  /** Approvals, most recent first, with their status as of now. */
  listApprovals(limit?: number): Promise<Approval[]>;
  /** Count a completed payment against the agent's daily and monthly limits. Call it once the payment succeeds. */
  recordSpend(decision: Decision): Promise<void>;
  /** Sign a receipt for a completed payment (needs `receiptSigningKey`). */
  issueReceipt(decision: Decision, details: ReceiptDetails): Promise<SignedReceipt>;
  /** The public key that verifies this store's receipts (needs `receiptSigningKey`). */
  receiptPublicKey(): JsonWebKey;
  /** A receipt plus what a reviewer needs to check it, as one JSON document for a dispute. */
  disputeEvidence(receipt: SignedReceipt): DisputeEvidence;
  /** The log of every attempt, most recent first. */
  listDecisions(limit?: number): Promise<Decision[]>;
  /**
   * The store's name: the one set in your Openbuy account (Settings), else
   * `merchant`. Used in receipts; show it wherever you ask the person.
   */
  merchantName(): string;
}

/** Stage from the request path (check 3). */
export function detectStage(url: string): Stage {
  const { pathname } = new URL(url);
  // ACP paths are /checkout_sessions/…, UCP's /checkout-sessions/…
  if (/\/checkout([_-]sessions)?(\/|$)/.test(pathname)) return 'checkout';
  if (/\/cart(\/|$)/.test(pathname)) return 'cart';
  return 'browse';
}

/**
 * JSON error response for a rejected decision (400, 401, 403, 422 or 429).
 *
 * An ACP request gets ACP's flat error shape (`{ type, code, message }`) and
 * its `Idempotency-Key` echoed back; any other request gets
 * `{ error: { code, message }, attempt_id, guidance }`, where `guidance`
 * tells the agent what to say to the person and what to do next.
 */
export function rejectResponse(decision: RejectDecision): Response {
  if (decision.intent.protocol === 'acp') {
    const { idempotencyKey } = decision.intent;
    return Response.json(
      { type: 'invalid_request', code: decision.code, message: decision.reason, ...decision.details },
      { status: decision.status, ...(idempotencyKey ? { headers: { 'idempotency-key': idempotencyKey } } : {}) },
    );
  }
  return Response.json(
    {
      error: { code: decision.code, message: decision.reason },
      attempt_id: decision.attemptId,
      guidance: guidanceFor(decision),
      ...decision.details,
    },
    { status: decision.status },
  );
}

async function readJsonBody(request: Request): Promise<unknown> {
  if (request.bodyUsed || !request.headers.get('content-type')?.includes('json')) return undefined;
  try {
    return await request.clone().json();
  } catch {
    return undefined;
  }
}

/** Ask the reviewer with a deadline, turning every way it can fail into a reason. */
async function askReviewer(
  reviewer: Reviewer,
  signals: ReviewSignals,
  timeoutMs: number,
): Promise<{ verdict: ReviewVerdict } | { failure: string }> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve('timeout');
    }, timeoutMs);
  });
  try {
    // Wrapped in an async call so a reviewer that throws synchronously is caught too.
    const result = await Promise.race([(async () => reviewer(signals, { abortSignal: controller.signal }))(), timedOut]);
    if (result === 'timeout') return { failure: `The review did not answer in ${timeoutMs} ms` };
    const verdict = checkVerdict(result);
    return typeof verdict === 'string' ? { failure: verdict } : { verdict };
  } catch (error) {
    return { failure: `The review failed: ${error instanceof Error ? error.message : String(error)}` };
  } finally {
    clearTimeout(timer);
  }
}

const sha256 = async (text: string) => base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

/**
 * Create the SDK client. One instance per store, reused across requests.
 *
 * @throws {TypeError | RangeError} when `merchant` is missing or the policy is not usable.
 */
export function createOpenbuy(options: OpenbuyOptions): Openbuy {
  if (!options.merchant) throw new TypeError('createOpenbuy: `merchant` is required');
  // Validated here, whether it is raw settings or already the result of definePolicy.
  let currentPolicy = definePolicy(options.policy);
  const acpVersions = options.acpVersions ?? ['2026-04-17'];
  const defaultCurrency = (options.currency ?? 'EUR').toUpperCase();
  const profiles = { ...DEFAULT_SIGNATURE_PROFILES, ...options.signatureProfiles };
  const store = options.store ?? createMemoryStore();
  const now = options.now ?? Date.now;
  const account = options.account
    ? connectAccount(options.account, { fetch: options.fetch ?? fetch, now })
    : undefined;
  const merchantNames = [options.merchant, ...(options.merchantAliases ?? [])];
  /** The name set in the account's Settings, else the one in the code. */
  const merchantName = () => account?.storeName() ?? options.merchant;
  const ipHashSalt = options.ipHashSalt ?? crypto.randomUUID();
  const directory = new KeyDirectory({
    now,
    ...(options.directoryCacheMs === undefined ? {} : { cacheMs: options.directoryCacheMs }),
    ...(options.allowInsecureDirectories === undefined ? {} : { allowInsecure: options.allowInsecureDirectories }),
    ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
  });

  const identify = (request: Request, abortSignal?: AbortSignal) =>
    verifyAgentSignature(request, {
      trustedAgents: options.trustedAgents ?? [],
      profiles,
      directory,
      clockSkewSeconds: options.clockSkewSeconds ?? 10,
      now,
      seenNonce: (key, ttlSeconds) => store.seenNonce(key, now(), ttlSeconds),
      ...(abortSignal === undefined ? {} : { abortSignal }),
    });

  /** Spend is tracked per verified agent; unknown agents are tracked per client. */
  const spendKey = (agent: AgentIdentity, clientKey: string) =>
    agent.status === 'verified' ? `agent:${agent.origin ?? agent.name}` : `unknown:${clientKey}`;
  const monthOf = (ms: number) => new Date(ms).toISOString().slice(0, 7);
  const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const baseLimits = (policy: Policy, agent: AgentIdentity): AgentLimits =>
    agent.status === 'verified' || policy.unknown === 'block' ? policy.verified : policy.unknown;

  async function evaluate(request: Request, evaluateOptions: EvaluateOptions = {}): Promise<Decision> {
    if (account) currentPolicy = (await account.policy()) ?? currentPolicy;
    const policy = currentPolicy; // one policy for the whole evaluation, even if it is replaced meanwhile
    const nowMs = now();
    const amount = evaluateOptions.amount;
    // An amount means money is about to move, so the limits must run, wherever the handler is mounted.
    const stage = evaluateOptions.stage ?? (amount === undefined ? detectStage(request.url) : 'checkout');
    if (stage === 'checkout' && (amount === undefined || !Number.isSafeInteger(amount) || amount < 0)) {
      throw new TypeError('evaluate: `amount` (integer, minor units) is required at the checkout stage');
    }
    if (stage !== 'checkout' && amount !== undefined) {
      throw new TypeError(`evaluate: \`amount\` is only checked at the checkout stage, not ${stage}`);
    }
    const currency = (evaluateOptions.currency ?? defaultCurrency).toUpperCase();
    const ipHash = evaluateOptions.ip === undefined ? undefined : await sha256(`${ipHashSalt}|${evaluateOptions.ip}`);
    const clientKey = evaluateOptions.clientKey ?? ipHash ?? 'anonymous';

    const checks: CheckResult[] = [];
    let agent: AgentIdentity = { status: 'unknown' };
    let limits = baseLimits(policy, agent);
    let mandates: Mandate[] = [];
    const { pathname } = new URL(request.url);
    const isAcp = /\/checkout_sessions(\/|$)/.test(pathname);
    const idempotencyKey = request.headers.get('idempotency-key');
    const intent: CheckoutIntent = {
      stage,
      currency,
      protocol: isAcp ? 'acp' : 'direct',
      ...(amount === undefined ? {} : { amount }),
      ...(idempotencyKey ? { idempotencyKey } : {}),
      ...(evaluateOptions.description ? { description: evaluateOptions.description } : {}),
    };
    let extras: Pick<Decision, 'payment' | 'review'> = {};
    // The store's customer wins over what the agent claims (read below).
    let buyer: Buyer | undefined = evaluateOptions.buyer;
    let idempotency: { key: string; fingerprint: string } | undefined;

    const finish = async (outcome: Pick<Decision, 'outcome'> & Record<string, unknown>): Promise<Decision> => {
      const decision = {
        attemptId: crypto.randomUUID(),
        at: new Date(nowMs).toISOString(),
        agent,
        intent,
        policyVersion: policy.version,
        limits,
        mandates,
        checks,
        client: clientKey,
        ...(ipHash === undefined ? {} : { ipHash }),
        ...(evaluateOptions.location ? { location: evaluateOptions.location } : {}),
        ...(buyer ? { buyer } : {}),
        ...extras,
        ...outcome,
      } as Decision;
      await store.saveDecision(decision);
      if (idempotency) {
        await store.saveIdempotent(idempotency.key, { fingerprint: idempotency.fingerprint, decision }, nowMs + IDEMPOTENCY_TTL_MS);
      }
      account?.report(toDecisionEvent(decision, merchantName()));
      try {
        options.onDecision?.(decision);
      } catch {
        // A logging hook must never break a checkout.
      }
      return decision;
    };
    const reject = (
      check: CheckResult['check'],
      status: RejectDecision['status'],
      code: RejectCode,
      reason: string,
      details?: Record<string, unknown>,
    ) => {
      checks.push({ check, passed: false, detail: reason });
      return finish({ outcome: 'reject', status, code, reason, ...(details ? { details } : {}) });
    };

    // Before the checks: is the request well-formed for its protocol? (ACP)
    if (isAcp) {
      const version = request.headers.get('api-version');
      if (version === null || !acpVersions.includes(version)) {
        return reject(
          'protocol',
          400,
          version === null ? 'missing_api_version' : 'unsupported_api_version',
          version === null ? 'API-Version header is required' : `API-Version ${version} is not supported`,
          { supported_versions: acpVersions },
        );
      }
      if (request.method === 'POST' && !idempotencyKey) {
        return reject('protocol', 400, 'idempotency_key_required', 'Idempotency-Key header is required on all POST requests');
      }
      checks.push({ check: 'protocol', passed: true, detail: `ACP ${version}` });
    }

    // 1. Rate limit (checkout attempts only: browsing a catalogue is not throttled here).
    const { rateLimit } = policy;
    if (rateLimit === false) {
      checks.push({ check: 'rate_limit', passed: true, detail: 'Turned off in the policy' });
    } else if (stage === 'checkout') {
      if ((await store.blockedUntil(clientKey)) > nowMs) {
        return reject('rate_limit', 429, 'rate_limited', 'Too many attempts. Blocked for now.');
      }
      const count = await store.countAttempt(clientKey, nowMs, rateLimit.windowMs);
      if (count > rateLimit.max) {
        await store.block(clientKey, nowMs + rateLimit.blockMs);
        return reject(
          'rate_limit',
          429,
          'rate_limited',
          `More than ${rateLimit.max} attempts in ${rateLimit.windowMs / 1000} s`,
        );
      }
      checks.push({ check: 'rate_limit', passed: true, detail: `${count} of ${rateLimit.max} attempts in the window` });
    } else {
      checks.push({ check: 'rate_limit', passed: true, detail: `Not applied at the ${stage} stage` });
    }

    const body = evaluateOptions.body !== undefined ? evaluateOptions.body : await readJsonBody(request);

    // A repeated Idempotency-Key gets the first decision back, before anything is counted twice.
    // Keys are scoped to the client and the endpoint: the same key on another path is unrelated.
    if (stage === 'checkout' && idempotencyKey) {
      const key = `${clientKey}|${request.method} ${pathname}|${idempotencyKey}`;
      const fingerprint = await sha256(canonicalJson([body ?? null, amount, currency]));
      const stored = await store.getIdempotent(key, nowMs);
      if (stored?.fingerprint === fingerprint) return { ...stored.decision, replayed: true };
      if (stored) {
        return reject('idempotency', 422, 'idempotency_conflict', 'This Idempotency-Key was used for a different request');
      }
      idempotency = { key, fingerprint };
    }

    // 2. Who are you?
    agent = await identify(request, evaluateOptions.abortSignal);
    limits = baseLimits(policy, agent);
    if (agent.status === 'invalid') {
      if (stage !== 'checkout' && policy.badSignatureWhileBrowsing === 'allow') {
        checks.push({ check: 'identity', passed: false, detail: `${agent.reason}. The catalogue and cart stay open.` });
        checks.push({ check: 'stage', passed: true, detail: stage });
        return finish({ outcome: 'allow' });
      }
      return reject('identity', 401, agent.code, agent.reason);
    }

    const reading = await readProtocols(request, body, agent, { ...(options.mandateIssuers ? { issuers: options.mandateIssuers } : {}), nowMs });
    if (reading.bindingError) return reject('identity', 401, 'body_binding_mismatch', reading.bindingError);
    if (reading.mandateError) return reject('rules', 403, 'mandate_invalid', reading.mandateError);
    intent.protocol = reading.protocol;
    if (reading.sessionId) intent.sessionId = reading.sessionId;
    if (reading.payment) extras = { ...extras, payment: reading.payment };
    buyer ??= reading.buyer;
    mandates = [...reading.mandates, ...(evaluateOptions.mandates ?? [])];
    checks.push({
      check: 'identity',
      passed: true,
      detail:
        agent.status === 'verified'
          ? `${agent.name} verified with ${agent.protocol} (tag ${agent.tag})`
          : 'No signature: unknown agent',
    });

    // 3. Stage: is this signature tag allowed here?
    // A UCP signature has no tag, so it is not limited to a stage.
    if (agent.status === 'verified' && agent.protocol !== 'ucp' && !findSignatureProfile(profiles, agent.tag)?.profile.stages.includes(stage)) {
      return reject('stage', 403, 'tag_not_allowed', `A ${agent.tag} signature cannot be used at the ${stage} stage`);
    }
    checks.push({ check: 'stage', passed: true, detail: stage });
    if (stage !== 'checkout' || amount === undefined) return finish({ outcome: 'allow' });

    // 4. Rules: the policy, lowered by any mandate. A pure function of these facts.
    const key = spendKey(agent, clientKey);
    const spentThisMonth = await store.spent(key, monthOf(nowMs));
    const spentToday = await store.spent(key, dayOf(nowMs));
    const ruling = decideCheckout(policy, {
      agent: agent.status,
      ...(agent.status === 'verified' ? { agentName: agent.name } : {}),
      amount,
      currency,
      spentThisMonth,
      spentToday,
      mandates,
      merchantNames,
      nowMs,
    });
    if (ruling.limits) limits = ruling.limits;
    if (ruling.outcome === 'reject') return reject('rules', ruling.status, ruling.code, ruling.reason);
    if (ruling.outcome === 'allow') {
      checks.push({ check: 'rules', passed: true, detail: ruling.detail });
      return finish({ outcome: 'allow' });
    }
    checks.push({ check: 'rules', passed: true, detail: `Needs approval: ${ruling.reason}` });

    // 5. Review: an optional decision model, for the cases the rules send to the person.
    // The mode set in the account's Settings wins over the one in the code.
    const mode = account?.reviewMode() ?? options.review?.mode ?? 'off';
    const reviewer = options.review?.reviewer ?? account?.review;
    if (mode !== 'off' && reviewer) {
      const policy = account?.reviewPolicy() ?? options.review?.policy;
      const signals = reviewSignals({
        store: merchantName(),
        ...(policy ? { policy } : {}),
        intent,
        spentToday,
        spentThisMonth,
        ...(evaluateOptions.location ? { location: evaluateOptions.location } : {}),
        nowMs,
      });
      const asked = await askReviewer(reviewer, signals, options.review?.timeoutMs ?? DEFAULT_REVIEW_TIMEOUT_MS);
      if ('failure' in asked) {
        // A model that fails, is slow or answers nonsense never decides: the person is asked.
        checks.push({ check: 'review', passed: false, detail: `${asked.failure}. The person is asked instead.` });
      } else {
        const { answers } = asked.verdict;
        const verdict = reviewVerdict(answers, { cause: ruling.cause, described: Boolean(intent.description) }, options.review);
        const applied = mode === 'decide' && verdict !== 'ask';
        const review: ReviewResult = { mode, ...asked.verdict, risk: Math.max(...Object.values(answers)), verdict, applied };
        extras = { ...extras, review };
        const said = describeReview(review);
        if (applied && verdict === 'refuse') {
          checks.push({ check: 'review', passed: false, detail: `${said}. Refused.` });
          return finish({
            outcome: 'reject',
            status: 403,
            code: 'declined_by_review',
            reason: 'The store’s review did not accept this purchase',
          });
        }
        if (applied) {
          checks.push({ check: 'review', passed: true, detail: `${said}. Paid without asking the person.` });
          return finish({ outcome: 'allow' });
        }
        checks.push({
          check: 'review',
          passed: true,
          detail: `${said}. ${mode === 'advise' && verdict !== 'ask' ? `Would ${verdict}; advising only, so the person is asked.` : 'The person is asked.'}`,
        });
      }
    }
    return finish({ outcome: 'needs_approval', reason: ruling.reason });
  }

  const asOfNow = (approval: Approval): Approval => ({ ...approval, status: approvalStatusAt(approval, now()) });
  const signingKey = (method: string): JsonWebKey => {
    if (!options.receiptSigningKey) throw new TypeError(`${method}: set \`receiptSigningKey\` in createOpenbuy`);
    return options.receiptSigningKey;
  };

  return {
    get policy() {
      return currentPolicy;
    },
    updatePolicy(next) {
      currentPolicy = definePolicy(next); // throws before anything changes
      return currentPolicy;
    },
    evaluate,
    identify: (request, identifyOptions) => identify(request, identifyOptions?.abortSignal),

    async requestApproval(decision) {
      if (decision.outcome !== 'needs_approval') {
        throw new TypeError('requestApproval: only a `needs_approval` decision can be approved');
      }
      const nowMs = now();
      const approval: Approval = {
        id: `appr_${crypto.randomUUID()}`,
        attemptId: decision.attemptId,
        status: 'pending',
        createdAt: new Date(nowMs).toISOString(),
        expiresAt: new Date(nowMs + currentPolicy.approvalTimeoutMs).toISOString(),
        decision,
      };
      await store.saveApproval(approval);
      return approval;
    },
    async getApproval(id) {
      const approval = await store.getApproval(id);
      return approval && asOfNow(approval);
    },
    async resolveApproval(id, answer, resolveOptions = {}) {
      const stored = await store.getApproval(id);
      if (!stored) throw new TypeError(`resolveApproval: unknown approval ${id}`);
      const current = asOfNow(stored);
      if (current.status !== 'pending') return current; // already answered, or too late
      const resolved: Approval = {
        ...stored,
        status: answer,
        resolvedAt: new Date(now()).toISOString(),
        ...(resolveOptions.method === undefined ? {} : { method: resolveOptions.method }),
      };
      await store.saveApproval(resolved);
      account?.report({ type: 'approval', attemptId: resolved.attemptId, at: resolved.resolvedAt ?? '', approvalId: resolved.id, status: resolved.status });
      return resolved;
    },
    listApprovals: async (limit) => (await store.listApprovals(limit)).map(asOfNow),

    async recordSpend(decision) {
      const { amount } = decision.intent;
      if (amount === undefined || decision.outcome === 'reject') {
        throw new TypeError('recordSpend: only allowed or approved checkouts can be recorded');
      }
      const key = spendKey(decision.agent, decision.client);
      const at = Date.parse(decision.at);
      await store.addSpend(key, monthOf(at), amount);
      await store.addSpend(key, dayOf(at), amount);
    },
    issueReceipt: (decision, details) =>
      issueReceipt(account?.storeName() ?? options.merchant, decision, details, signingKey('issueReceipt'), now),
    receiptPublicKey: () => publicJwkOf(signingKey('receiptPublicKey')),
    disputeEvidence: (receipt) => buildDisputeEvidence(receipt, signingKey('disputeEvidence')),
    listDecisions: (limit) => store.listDecisions(limit),
    merchantName,
  };
}
