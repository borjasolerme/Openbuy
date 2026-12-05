import { describe, expect, it } from 'vitest';
import {
  createOpenbuy,
  DEFAULT_POLICY,
  definePolicy,
  money,
  policyToCode,
  policyToInput,
  PROTOCOLS,
  rejectResponse,
  type Decision,
  type RejectDecision,
  type Reviewer,
} from '../src/index.ts';
import { createTestAgent } from '../src/testing.ts';

const summary = (d: Decision) => (d.outcome === 'reject' ? `${d.status} ${d.code}` : d.outcome);
const post = (path: string, headers: Record<string, string> = {}, body: unknown = {}) =>
  new Request(`https://store.test${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
const acp = { 'api-version': '2026-04-17', 'idempotency-key': 'key-1' };

async function setup() {
  const agent = await createTestAgent({ origin: 'https://agent.test' });
  const openbuy = createOpenbuy({ merchant: 'Demo store', trustedAgents: [agent.trusted({ keys: true })] });
  return { agent, openbuy };
}

describe('Web Bot Auth conformance', () => {
  it('accepts a signature that covers @target-uri instead of @authority (IETF draft, section 4.2)', async () => {
    const { agent, openbuy } = await setup();
    const signed = await agent.sign(post('/api/checkout'), { components: ['@target-uri'] });
    expect(summary(await openbuy.evaluate(signed, { amount: 5_000 }))).toBe('allow');
  });

  it('rejects a signature that covers neither', async () => {
    const { agent, openbuy } = await setup();
    const signed = await agent.sign(post('/api/checkout'), { components: ['@method'] });
    const decision = await openbuy.evaluate(signed, { amount: 5_000 });
    expect(decision).toMatchObject({ status: 401, code: 'invalid_signature', reason: 'Signature must cover @authority or @target-uri' });
  });

  it('accepts alg="Ed25519" as well as the registered "ed25519"', async () => {
    const { agent, openbuy } = await setup();
    const signed = await agent.sign(post('/api/checkout'));
    const headers = new Headers(signed.headers);
    // The alg parameter is part of what is signed, so re-sign with the other spelling.
    const capitalised = await agent.sign(post('/api/checkout'), { alg: 'Ed25519' });
    expect(capitalised.headers.get('signature-input')).toContain('alg="Ed25519"');
    expect(headers.get('signature-input')).toContain('alg="ed25519"');
    expect(summary(await openbuy.evaluate(capitalised, { amount: 5_000 }))).toBe('allow');
    expect(summary(await openbuy.evaluate(signed, { amount: 5_000 }))).toBe('allow');
  });

  it('treats Signature-Input without Signature as a broken signature', async () => {
    const { openbuy } = await setup();
    const request = post('/api/checkout', { 'signature-input': 'sig1=("@authority");created=1;expires=2;keyid="k";tag="web-bot-auth"' });
    expect(summary(await openbuy.evaluate(request, { amount: 5_000 }))).toBe('401 invalid_signature');
  });
});

describe('ACP conformance', () => {
  it("does not mistake ACP's own Signature header for a Web Bot Auth signature", async () => {
    const { openbuy } = await setup();
    const request = post('/checkout_sessions/cs_1/complete', { ...acp, signature: 'dGVzdA', timestamp: '2026-12-05T10:00:00Z' });
    const decision = await openbuy.evaluate(request, { amount: 5_000 });
    expect(decision).toMatchObject({ outcome: 'needs_approval', agent: { status: 'unknown' }, intent: { protocol: 'acp' } });
  });

  it('requires a supported API-Version: 400 with supported_versions', async () => {
    const { openbuy } = await setup();
    const missing = await openbuy.evaluate(post('/checkout_sessions', { 'idempotency-key': 'k' }), { amount: 5_000 });
    expect(summary(missing)).toBe('400 missing_api_version');

    const old = await openbuy.evaluate(post('/checkout_sessions', { ...acp, 'api-version': '1999-01-01' }), { amount: 5_000 });
    expect(summary(old)).toBe('400 unsupported_api_version');
    const response = rejectResponse(old as RejectDecision);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      type: 'invalid_request',
      code: 'unsupported_api_version',
      message: 'API-Version 1999-01-01 is not supported',
      supported_versions: ['2026-04-17'],
    });
  });

  it('requires Idempotency-Key on POST: 400 idempotency_key_required', async () => {
    const { openbuy } = await setup();
    const decision = await openbuy.evaluate(post('/checkout_sessions', { 'api-version': '2026-04-17' }), { amount: 5_000 });
    expect(summary(decision)).toBe('400 idempotency_key_required');
    expect(await rejectResponse(decision as RejectDecision).json()).toEqual({
      type: 'invalid_request',
      code: 'idempotency_key_required',
      message: 'Idempotency-Key header is required on all POST requests',
    });
  });

  it('scopes Idempotency-Key to the endpoint: the same key on another path is independent', async () => {
    const { openbuy } = await setup();
    const create = await openbuy.evaluate(post('/checkout_sessions', acp), { amount: 5_000 });
    const complete = await openbuy.evaluate(post('/checkout_sessions/cs_1/complete', acp), { amount: 5_000 });
    expect(summary(create)).toBe('needs_approval');
    expect(summary(complete)).toBe('needs_approval');
    expect(complete.attemptId).not.toBe(create.attemptId);
    expect(complete.replayed).toBeUndefined();

    // Same endpoint, same key, different body → 422, in ACP's error shape, key echoed.
    const conflict = await openbuy.evaluate(post('/checkout_sessions', acp, { other: true }), { amount: 5_000 });
    expect(summary(conflict)).toBe('422 idempotency_conflict');
    const response = rejectResponse(conflict as RejectDecision);
    expect(response.headers.get('idempotency-key')).toBe('key-1');
    expect(await response.json()).toMatchObject({ type: 'invalid_request', code: 'idempotency_conflict' });
  });

  it('keeps the plain error shape for requests that are not ACP', async () => {
    const { openbuy } = await setup();
    const decision = await openbuy.evaluate(post('/api/checkout'), { amount: 99_000 });
    expect(await rejectResponse(decision as RejectDecision).json()).toMatchObject({
      error: { code: 'over_limit' },
      attempt_id: decision.attemptId,
    });
  });
});

describe('guardrails can be changed, added and removed', () => {
  it('removes a guardrail with null, and adds one by setting it', () => {
    const policy = definePolicy({
      verified: { blockAbove: null, monthlyLimit: null, dailyLimit: money(200) },
      rateLimit: false,
    });
    expect(policy.verified).toEqual({ autoApproveMax: 30_000, dailyLimit: 20_000 });
    expect(policy.rateLimit).toBe(false);
  });

  it('applies removed guardrails: no price block, no monthly limit, no rate limit', async () => {
    const agent = await createTestAgent();
    const openbuy = createOpenbuy({
      merchant: 'Demo store',
      trustedAgents: [agent.trusted({ keys: true })],
      policy: { verified: { blockAbove: null, monthlyLimit: null }, rateLimit: false },
    });
    for (let i = 0; i < 8; i++) {
      // €9,000 each, 8 times in a row: only the auto-approve limit still applies.
      expect(summary(await openbuy.evaluate(await agent.sign(post('/api/checkout')), { amount: money(9_000) }))).toBe('needs_approval');
    }
  });

  it('updatePolicy takes effect on the next request, and a bad policy changes nothing', async () => {
    const agent = await createTestAgent();
    const openbuy = createOpenbuy({ merchant: 'Demo store', trustedAgents: [agent.trusted({ keys: true })] });
    const buy = async () => summary(await openbuy.evaluate(await agent.sign(post('/api/checkout')), { amount: money(340) }));
    expect(await buy()).toBe('needs_approval');

    const next = openbuy.updatePolicy({ version: '2', verified: { autoApproveMax: money(400) } });
    expect(openbuy.policy).toBe(next);
    expect(await buy()).toBe('allow');

    expect(() => openbuy.updatePolicy({ verified: { autoApproveMax: money(900) } })).toThrow(RangeError);
    expect(openbuy.policy).toBe(next);
    expect((await openbuy.listDecisions())[0]?.policyVersion).toBe('2');
  });

  it('policyToCode writes code that rebuilds the same policy', () => {
    const policy = definePolicy({
      version: '2026-12',
      verified: { autoApproveMax: money(120.5), monthlyLimit: null, dailyLimit: money(600), alwaysAsk: true },
      unknown: 'block',
      agents: { 'chatgpt.com': { autoApproveMax: money(100) }, 'bad-bot': 'block' },
      currencies: ['EUR', 'USD'],
      approvalTimeoutMs: 90_000,
      badSignatureWhileBrowsing: 'reject',
      rateLimit: false,
    });
    const code = policyToCode(policy);
    expect(code).toContain("import { definePolicy, money } from '@openbuy/merchant';");
    expect(code).toContain('autoApproveMax: money(120.50),');
    expect(code).toContain('monthlyLimit: null,');

    // Run the generated code and compare.
    const body = code.replace(/^import .*$/m, '').replace('export const policy =', 'return');
    const rebuilt = new Function('definePolicy', 'money', body)(definePolicy, money);
    expect(rebuilt).toEqual(policy);
    expect(new Function('definePolicy', 'money', policyToCode(DEFAULT_POLICY).replace(/^import .*$/m, '').replace('export const policy =', 'return'))(definePolicy, money)).toEqual(DEFAULT_POLICY);
  });

  it('policyToInput survives JSON: removed guardrails stay removed', () => {
    const policy = definePolicy({ verified: { blockAbove: null }, agents: { bot: { monthlyLimit: null } }, rateLimit: false });
    const overTheWire = JSON.parse(JSON.stringify(policyToInput(policy)));
    expect(definePolicy(overTheWire)).toEqual(policy);
    // Without it, JSON drops the absent limit and the default comes back.
    expect(definePolicy(JSON.parse(JSON.stringify(policy))).verified.blockAbove).toBe(50_000);
    expect(definePolicy(policy)).toBe(policy);
  });
});

describe('protocol catalog', () => {
  it('says what is followed and what is not, for every protocol', () => {
    for (const protocol of PROTOCOLS) {
      expect(protocol.follows.length).toBeGreaterThan(0);
      expect(protocol.gaps.length).toBeGreaterThan(0);
    }
  });
});

describe('Mastercard Agent Pay conformance', () => {
  it('accepts the agent-pay-auth tag, however it is capitalised', async () => {
    const mastercard = await createTestAgent({ name: 'mc-agent', signatureAgent: 'none' });
    const openbuy = createOpenbuy({ merchant: 'Demo store', trustedAgents: [mastercard.trusted()] });
    for (const tag of ['agent-pay-auth', 'Agent-pay-auth']) {
      const decision = await openbuy.evaluate(await mastercard.sign(post('/api/checkout'), { tag }), { amount: 5_000 });
      expect(decision).toMatchObject({
        outcome: 'allow',
        agent: { status: 'verified', protocol: 'mastercard-agent-pay', tag: 'agent-pay-auth' },
      });
    }
  });

  it('matches every tag without regard to case, and still refuses a browsing tag at checkout', async () => {
    const visa = await createTestAgent({ name: 'visa-agent', signatureAgent: 'none' });
    const openbuy = createOpenbuy({ merchant: 'Demo store', trustedAgents: [visa.trusted({ network: 'visa' })] });
    const pay = await openbuy.evaluate(await visa.sign(post('/api/checkout'), { tag: 'Agent-Payer-Auth' }), { amount: 5_000 });
    expect(pay).toMatchObject({ outcome: 'allow', agent: { tag: 'agent-payer-auth', protocol: 'visa-tap' } });
    const browse = await openbuy.evaluate(await visa.sign(post('/api/checkout'), { tag: 'Agent-Browser-Auth' }), { amount: 5_000 });
    expect(summary(browse)).toBe('403 tag_not_allowed');
  });
});

describe('a reviewer that fails never decides: the person is asked', () => {
  async function evaluateWith(reviewer: Reviewer) {
    const agent = await createTestAgent();
    const openbuy = createOpenbuy({
      merchant: 'Demo store',
      trustedAgents: [agent.trusted({ keys: true })],
      review: { mode: 'decide', reviewer, timeoutMs: 50 },
    });
    return openbuy.evaluate(await agent.sign(post('/api/checkout')), { amount: money(340) });
  }
  const reviewCheck = (d: Decision) => d.checks.find((c) => c.check === 'review');

  it('when it throws', async () => {
    const decision = await evaluateWith(() => {
      throw new Error('model server down');
    });
    expect(decision.outcome).toBe('needs_approval');
    expect(decision.review).toBeUndefined();
    expect(reviewCheck(decision)).toEqual({
      check: 'review',
      passed: false,
      detail: 'The review failed: model server down. The person is asked instead.',
    });
  });

  it('when it rejects or returns nonsense', async () => {
    expect((await evaluateWith(async () => Promise.reject(new Error('503')))).outcome).toBe('needs_approval');
    const nonsense = await evaluateWith((() => ({ answers: { resale: 'high' } })) as never);
    expect(nonsense.outcome).toBe('needs_approval');
    expect(reviewCheck(nonsense)?.detail).toBe('The reviewer did not return answers from 0 to 1. The person is asked instead.');
    // A number outside 0 to 1 is not an answer either, even one that would approve.
    const negative = await evaluateWith(() => ({ model: 'm', answers: { resale: -1 } }));
    expect(negative.outcome).toBe('needs_approval');
  });

  it('when it never answers: it stops waiting and tells it to abort', async () => {
    let aborted = false;
    const started = Date.now();
    const decision = await evaluateWith((_signals, { abortSignal }) => {
      abortSignal.addEventListener('abort', () => (aborted = true));
      return new Promise(() => {});
    });
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(decision.outcome).toBe('needs_approval');
    expect(reviewCheck(decision)?.detail).toBe('The review did not answer in 50 ms. The person is asked instead.');
    expect(aborted).toBe(true);
  });
});
