import { describe, expect, it } from 'vitest';
import {
  approvalResponse,
  createOpenbuy,
  decideCheckout,
  DEFAULT_POLICY,
  definePolicy,
  generateReceiptKey,
  money,
  PROTOCOLS,
  verifyReceipt,
  type CheckoutFacts,
  type CheckoutRuling,
  type Decision,
} from '../src/index.ts';
import { createTestAgent } from '../src/testing.ts';

const summary = (r: CheckoutRuling | Decision) => (r.outcome === 'reject' ? `${r.status} ${r.code}` : r.outcome);
const eur = (major: number, extra: Partial<CheckoutFacts> = {}): CheckoutFacts => ({
  agent: 'verified',
  amount: money(major),
  currency: 'EUR',
  ...extra,
});
const checkout = (headers: Record<string, string> = {}, body: unknown = { productId: 'x' }) =>
  new Request('https://store.test/api/checkout', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

describe('definePolicy', () => {
  it('fills in the defaults from the README: €300 / €500 / €1,000, 5 attempts in 10 s, 10 minutes to answer', () => {
    expect(DEFAULT_POLICY).toMatchObject({
      version: '1',
      verified: { autoApproveMax: 30_000, blockAbove: 50_000, monthlyLimit: 100_000 },
      unknown: { autoApproveMax: 0, blockAbove: 30_000, monthlyLimit: 30_000 },
      approvalTimeoutMs: 600_000,
      badSignatureWhileBrowsing: 'allow',
      rateLimit: { max: 5, windowMs: 10_000, blockMs: 60_000 },
    });
  });

  it('merges partial settings and normalizes currencies', () => {
    const policy = definePolicy({ version: 'v2', verified: { autoApproveMax: money(100) }, currencies: ['eur'] });
    expect(policy.verified).toEqual({ autoApproveMax: 10_000, blockAbove: 50_000, monthlyLimit: 100_000 });
    expect(policy.currencies).toEqual(['EUR']);
  });

  it('is frozen, so a decision cannot change the rules', () => {
    expect(Object.isFrozen(DEFAULT_POLICY)).toBe(true);
    expect(() => ((DEFAULT_POLICY.verified as { blockAbove: number }).blockAbove = 1)).toThrow(TypeError);
  });

  it('rejects settings that make no sense', () => {
    expect(() => definePolicy({ verified: { autoApproveMax: 600_00 } })).toThrow(RangeError);
    expect(() => definePolicy({ verified: { monthlyLimit: -1 } })).toThrow(TypeError);
    expect(() => definePolicy({ verified: { blockAbove: 12.5 } })).toThrow(TypeError);
    expect(() => definePolicy({ agents: { bot: { autoApproveMax: 999_999 } } })).toThrow(RangeError);
    expect(() => definePolicy({ approvalTimeoutMs: 0 })).toThrow(RangeError);
    expect(() => definePolicy({ version: '' })).toThrow(TypeError);
    expect(() => money(-1)).toThrow(RangeError);
  });
});

describe('decideCheckout: every case, same inputs → same outcome', () => {
  const policy = definePolicy({
    verified: { dailyLimit: money(600) },
    agents: { 'careful-bot': { autoApproveMax: money(50) }, 'asks-bot': { alwaysAsk: true }, 'bad-bot': 'block' },
    currencies: ['EUR'],
  });

  it.each<[string, CheckoutFacts, string]>([
    ['verified, €300 (at the limit) pays at once', eur(300), 'allow'],
    ['verified, €300.01 needs the OK', eur(300.01), 'needs_approval'],
    ['verified, €500 (at the limit) needs the OK', eur(500), 'needs_approval'],
    ['verified, €500.01 is blocked', eur(500.01), '403 over_limit'],
    ['unknown, €50 always needs the OK', eur(50, { agent: 'unknown' }), 'needs_approval'],
    ['unknown, €300 needs the OK', eur(300, { agent: 'unknown' }), 'needs_approval'],
    ['unknown, €340 is blocked (lower limits)', eur(340, { agent: 'unknown' }), '403 over_limit'],
    ['monthly limit: €800 spent + €300', eur(300, { spentThisMonth: money(800) }), '403 monthly_limit'],
    ['monthly limit: €700 spent + €300 is exactly €1,000', eur(300, { spentThisMonth: money(700) }), 'allow'],
    ['daily limit: €400 spent today + €300', eur(300, { spentToday: money(400) }), '403 daily_limit'],
    ['a currency the store does not sell in', { ...eur(10), currency: 'USD' }, '403 currency_not_accepted'],
    ['per-agent override lowers auto-approve', eur(120, { agentName: 'careful-bot' }), 'needs_approval'],
    ['per-agent override: always ask', eur(5, { agentName: 'asks-bot' }), 'needs_approval'],
    ['per-agent block', eur(5, { agentName: 'bad-bot' }), '403 agent_blocked'],
  ])('%s', (_name, facts, expected) => {
    expect(summary(decideCheckout(policy, facts))).toBe(expected);
    expect(decideCheckout(policy, facts)).toEqual(decideCheckout(policy, facts));
  });

  it('refuses unsigned agents when the policy says so', () => {
    const strict = definePolicy({ unknown: 'block' });
    expect(summary(decideCheckout(strict, eur(10, { agent: 'unknown' })))).toBe('401 signature_required');
    expect(summary(decideCheckout(strict, eur(10)))).toBe('allow');
  });
});

describe('policy in evaluate()', () => {
  it('applies per-agent overrides, blocks and currencies', async () => {
    const good = await createTestAgent({ name: 'good-bot', origin: 'https://good.test' });
    const bad = await createTestAgent({ name: 'bad-bot', origin: 'https://bad.test' });
    const openbuy = createOpenbuy({
      merchant: 'Demo store',
      trustedAgents: [good.trusted({ keys: true }), bad.trusted({ keys: true })],
      policy: { version: '2026-12', agents: { 'good-bot': { autoApproveMax: money(400) }, 'bad-bot': 'block' }, currencies: ['EUR'] },
    });
    const allowed = await openbuy.evaluate(await good.sign(checkout()), { amount: money(340) });
    expect(allowed).toMatchObject({ outcome: 'allow', policyVersion: '2026-12', limits: { autoApproveMax: 40_000 } });
    expect(summary(await openbuy.evaluate(await bad.sign(checkout()), { amount: money(5) }))).toBe('403 agent_blocked');
    expect(summary(await openbuy.evaluate(await good.sign(checkout()), { amount: 500, currency: 'usd' }))).toBe(
      '403 currency_not_accepted',
    );
  });

  it('keeps the catalogue and cart open for a bad signature, but not the checkout', async () => {
    const agent = await createTestAgent();
    const stranger = await createTestAgent({ origin: 'https://stranger.test' });
    const openbuy = createOpenbuy({ merchant: 'Demo store', trustedAgents: [agent.trusted({ keys: true })] });

    const browsing = await openbuy.evaluate(await stranger.sign(new Request('https://store.test/api/products')));
    expect(browsing).toMatchObject({ outcome: 'allow', agent: { status: 'invalid', code: 'untrusted_agent' } });
    const cart = await openbuy.evaluate(await stranger.sign(new Request('https://store.test/api/cart', { method: 'POST' })));
    expect(cart.outcome).toBe('allow');
    expect(summary(await openbuy.evaluate(await stranger.sign(checkout()), { amount: 100 }))).toBe('401 untrusted_agent');

    const strict = createOpenbuy({ merchant: 'Demo store', policy: { badSignatureWhileBrowsing: 'reject' } });
    const refused = await strict.evaluate(await stranger.sign(new Request('https://store.test/api/products')));
    expect(summary(refused)).toBe('401 untrusted_agent');
  });

  it('counts daily and monthly spend, and never keeps the raw IP', async () => {
    const agent = await createTestAgent();
    const openbuy = createOpenbuy({
      merchant: 'Demo store',
      trustedAgents: [agent.trusted({ keys: true })],
      policy: { verified: { dailyLimit: money(500) } },
      ipHashSalt: 'pepper',
    });
    const first = await openbuy.evaluate(await agent.sign(checkout()), { amount: money(300), ip: '203.0.113.7' });
    expect(first.outcome).toBe('allow');
    expect(first.ipHash).toMatch(/^[\w-]{43}$/);
    expect(first.client).toBe(first.ipHash);
    expect(JSON.stringify(first)).not.toContain('203.0.113.7');
    await openbuy.recordSpend(first);
    expect(summary(await openbuy.evaluate(await agent.sign(checkout()), { amount: money(300) }))).toBe('403 daily_limit');
  });
});

describe('Idempotency-Key', () => {
  it('returns the first decision for a repeated request, and 422 for a different one', async () => {
    const openbuy = createOpenbuy({ merchant: 'Demo store' });
    const first = await openbuy.evaluate(checkout({ 'idempotency-key': 'k1' }), { amount: money(50) });
    const again = await openbuy.evaluate(checkout({ 'idempotency-key': 'k1' }), { amount: money(50) });
    expect(again).toEqual({ ...first, replayed: true });
    expect(first.replayed).toBeUndefined();
    expect(await openbuy.listDecisions()).toHaveLength(1); // the replay is not a new attempt

    const different = await openbuy.evaluate(checkout({ 'idempotency-key': 'k1' }, { productId: 'other' }), { amount: money(50) });
    expect(summary(different)).toBe('422 idempotency_conflict');
  });
});

describe('asking the person', () => {
  async function setup() {
    let nowMs = Date.parse('2026-12-05T10:00:00Z');
    const agent = await createTestAgent();
    const { privateJwk, publicJwk } = await generateReceiptKey();
    const openbuy = createOpenbuy({
      merchant: 'Demo store',
      trustedAgents: [agent.trusted({ keys: true })],
      receiptSigningKey: privateJwk,
      now: () => nowMs,
    });
    const decide = async (amount: number) =>
      openbuy.evaluate(await agent.sign(checkout(), { now: nowMs }), { amount, ip: '203.0.113.7' });
    return { openbuy, decide, publicJwk, advance: (ms: number) => (nowMs += ms) };
  }

  it('approved: the person says Yes, and the receipt records it', async () => {
    const { openbuy, decide, publicJwk } = await setup();
    const decision = await decide(money(340));
    const pending = await openbuy.requestApproval(decision);
    expect(pending).toMatchObject({ status: 'pending', attemptId: decision.attemptId, expiresAt: '2026-12-05T10:10:00.000Z' });
    expect(approvalResponse(pending).status).toBe(202);

    const approved = await openbuy.resolveApproval(pending.id, 'approved', { method: 'bank-challenge' });
    expect(approved.status).toBe('approved');
    expect(approvalResponse(approved).status).toBe(200);

    const signed = await openbuy.issueReceipt(decision, { approval: approved, priceCharged: money(340), paymentRef: 'tx_1', paymentProvider: 'obp' });
    expect(signed.receipt.approval).toEqual({ by: 'person', approvalId: pending.id, method: 'bank-challenge', at: approved.resolvedAt });
    expect(signed.receipt.ipHash).toBe(decision.ipHash);
    expect(await verifyReceipt(signed, publicJwk)).toBe(true);

    const evidence = openbuy.disputeEvidence(signed);
    expect(evidence.publicKey).toEqual(openbuy.receiptPublicKey());
    expect(evidence.summary).toContain('The person approved it');
    expect(evidence.summary).toContain('340.00 EUR');
    expect(await verifyReceipt(evidence.receipt, evidence.publicKey)).toBe(true);
  });

  it('declined: the person says No → 402', async () => {
    const { openbuy, decide } = await setup();
    const pending = await openbuy.requestApproval(await decide(money(340)));
    const declined = await openbuy.resolveApproval(pending.id, 'declined');
    const response = approvalResponse(declined);
    expect(response.status).toBe(402);
    expect(await response.json()).toMatchObject({ error: { code: 'approval_declined' } });
  });

  it('expired: no answer in 10 minutes → 402, and a late Yes changes nothing', async () => {
    const { openbuy, decide, advance } = await setup();
    const pending = await openbuy.requestApproval(await decide(money(340)));
    advance(9 * 60_000 + 59_000);
    expect((await openbuy.getApproval(pending.id))?.status).toBe('pending');
    advance(1_000);
    const expired = await openbuy.getApproval(pending.id);
    expect(expired?.status).toBe('expired');
    expect(approvalResponse(expired!).status).toBe(402);
    expect(await approvalResponse(expired!).json()).toMatchObject({ error: { code: 'approval_expired' } });
    expect((await openbuy.resolveApproval(pending.id, 'approved')).status).toBe('expired');
    expect((await openbuy.listApprovals())[0]?.status).toBe('expired');
  });

  it('guards the receipt: needs the approval, and never more than the price shown', async () => {
    const { openbuy, decide } = await setup();
    const grey = await decide(money(340));
    const details = { priceCharged: money(340), paymentRef: 'tx', paymentProvider: 'obp' };
    await expect(openbuy.issueReceipt(grey, details)).rejects.toThrow(TypeError);
    const pending = await openbuy.requestApproval(grey);
    await expect(openbuy.issueReceipt(grey, { ...details, approval: pending })).rejects.toThrow(TypeError);

    const auto = await decide(money(100));
    await expect(openbuy.issueReceipt(auto, { ...details, priceCharged: money(101) })).rejects.toThrow(RangeError);
    await expect(openbuy.requestApproval(auto)).rejects.toThrow(TypeError);
  });
});

describe('protocol catalog', () => {
  it('lists the six protocols with https links', () => {
    expect(PROTOCOLS.map((p) => p.id)).toEqual(['web-bot-auth', 'visa-tap', 'mastercard-agent-pay', 'acp', 'ucp', 'ap2']);
    for (const protocol of PROTOCOLS) {
      expect(protocol.links.length).toBeGreaterThan(0);
      for (const link of protocol.links) expect(link.url).toMatch(/^https:\/\//);
    }
  });
});
