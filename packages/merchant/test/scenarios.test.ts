import { describe, expect, it } from 'vitest';
import { createOpenbuy, explainDecision, type Decision } from '../src/index.ts';
import { createTestAgent, directoryFetch } from '../src/testing.ts';

const checkout = (body: unknown = { productId: 'headphones' }) =>
  new Request('https://store.test/api/checkout', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

async function setup() {
  // Web Bot Auth, Signature-Agent as a string (what Cloudflare verifies).
  const cloudflare = await createTestAgent({ origin: 'https://cf-agent.test', signatureAgent: 'string' });
  // Web Bot Auth, Signature-Agent as a dictionary (later IETF drafts).
  const ietf = await createTestAgent({ origin: 'https://ietf-agent.test', signatureAgent: 'dictionary' });
  // Card network agents: no Signature-Agent, keys come from the network's registry.
  const visa = await createTestAgent({ name: 'visa-agent', signatureAgent: 'none' });
  const mastercard = await createTestAgent({ name: 'mc-agent', signatureAgent: 'none' });

  const openbuy = createOpenbuy({
    merchant: 'Demo store',
    trustedAgents: [
      cloudflare.trusted(),
      ietf.trusted(),
      visa.trusted({ network: 'visa' }),
      mastercard.trusted({ network: 'mastercard' }),
    ],
    fetch: directoryFetch(cloudflare, ietf),
  });
  return { openbuy, cloudflare, ietf, visa, mastercard };
}

const summary = (d: Decision) => (d.outcome === 'reject' ? `${d.status} ${d.code}` : d.outcome);

describe('the 7 end-to-end scenarios', () => {
  it('Web Bot Auth (Cloudflare format), €200 → allow', async () => {
    const { openbuy, cloudflare } = await setup();
    const decision = await openbuy.evaluate(await cloudflare.sign(checkout()), { amount: 20_000 });
    expect(summary(decision)).toBe('allow');
    expect(decision.agent).toMatchObject({ status: 'verified', protocol: 'web-bot-auth', name: 'cf-agent.test' });
  });

  it('Web Bot Auth (IETF dictionary format), €340 → needs_approval', async () => {
    const { openbuy, ietf } = await setup();
    const decision = await openbuy.evaluate(await ietf.sign(checkout()), { amount: 34_000 });
    expect(summary(decision)).toBe('needs_approval');
    expect(decision.agent).toMatchObject({ status: 'verified', origin: 'https://ietf-agent.test' });
  });

  it('Visa TAP payer signature, €100 → allow', async () => {
    const { openbuy, visa } = await setup();
    const decision = await openbuy.evaluate(await visa.sign(checkout(), { tag: 'agent-payer-auth' }), { amount: 10_000 });
    expect(summary(decision)).toBe('allow');
    expect(decision.agent).toMatchObject({ protocol: 'visa-tap', network: 'visa', tag: 'agent-payer-auth' });
  });

  it('Visa "browse" signature used to pay → 403', async () => {
    const { openbuy, visa } = await setup();
    const decision = await openbuy.evaluate(await visa.sign(checkout(), { tag: 'agent-browser-auth' }), { amount: 10_000 });
    expect(summary(decision)).toBe('403 tag_not_allowed');
  });

  it('Mastercard Agent Pay, €600 → 403 (above €500)', async () => {
    const { openbuy, mastercard } = await setup();
    const decision = await openbuy.evaluate(await mastercard.sign(checkout(), { tag: 'agent-payer-auth' }), { amount: 60_000 });
    expect(summary(decision)).toBe('403 over_limit');
    expect(decision.agent).toMatchObject({ protocol: 'mastercard-agent-pay', network: 'mastercard' });
  });

  it('tampered signature → 401', async () => {
    const { openbuy, cloudflare } = await setup();
    const signed = await cloudflare.sign(checkout());
    // Same signature, replayed against another host: @authority no longer matches.
    const moved = new Request('https://evil.test/api/checkout', { method: 'POST', headers: signed.headers });
    const decision = await openbuy.evaluate(moved, { amount: 20_000 });
    expect(summary(decision)).toBe('401 invalid_signature');
  });

  it('no signature (Claude today), €50 → needs_approval', async () => {
    const { openbuy } = await setup();
    const decision = await openbuy.evaluate(checkout(), { amount: 5_000 });
    expect(summary(decision)).toBe('needs_approval');
    expect(decision.agent).toEqual({ status: 'unknown' });
  });
});

describe('identity', () => {
  it('rejects a signed agent the store does not trust', async () => {
    const { openbuy } = await setup();
    const stranger = await createTestAgent({ origin: 'https://stranger.test' });
    const decision = await openbuy.evaluate(await stranger.sign(checkout()), { amount: 1_000 });
    expect(summary(decision)).toBe('401 untrusted_agent');
  });

  it('rejects a replayed signature (same nonce)', async () => {
    const { openbuy, cloudflare } = await setup();
    const signed = await cloudflare.sign(checkout());
    expect(summary(await openbuy.evaluate(signed.clone(), { amount: 1_000 }))).toBe('allow');
    expect(summary(await openbuy.evaluate(signed.clone(), { amount: 1_000 }))).toBe('401 replayed_signature');
  });

  it('rejects an expired signature', async () => {
    const { openbuy, cloudflare } = await setup();
    const signed = await cloudflare.sign(checkout(), { now: Date.now() - 10 * 60_000, expiresIn: 60 });
    expect(summary(await openbuy.evaluate(signed, { amount: 1_000 }))).toBe('401 invalid_signature');
  });

  it('rejects a card-network signature without a nonce', async () => {
    const { openbuy, visa } = await setup();
    const signed = await visa.sign(checkout(), { tag: 'agent-payer-auth', nonce: null });
    expect(summary(await openbuy.evaluate(signed, { amount: 1_000 }))).toBe('401 invalid_signature');
  });

  it('rejects Visa body objects that are not bound to the HTTP signature', async () => {
    const { openbuy, visa } = await setup();
    const body = { agenticConsumer: { nonce: 'some-other-nonce', kid: visa.keyId } };
    const signed = await visa.sign(checkout(body), { tag: 'agent-payer-auth', nonce: 'nonce-1' });
    expect(summary(await openbuy.evaluate(signed, { amount: 1_000 }))).toBe('401 body_binding_mismatch');

    const bound = { agenticPaymentContainer: { nonce: 'nonce-2', kid: visa.keyId } };
    const ok = await openbuy.evaluate(await visa.sign(checkout(bound), { tag: 'agent-payer-auth', nonce: 'nonce-2' }), {
      amount: 1_000,
    });
    expect(summary(ok)).toBe('allow');
    expect(ok.payment).toEqual({ type: 'network_token', network: 'visa' });
  });

  it('lets a browse signature browse', async () => {
    const { openbuy, visa } = await setup();
    const request = new Request('https://store.test/api/products');
    const decision = await openbuy.evaluate(await visa.sign(request, { tag: 'agent-browser-auth' }));
    expect(summary(decision)).toBe('allow');
    expect(decision.intent.stage).toBe('browse');
  });
});

describe('rules, mandates and rate limit', () => {
  it('blocks after more than 5 checkout attempts in 10 s', async () => {
    const { openbuy } = await setup();
    const outcomes: string[] = [];
    for (let i = 0; i < 7; i++) {
      outcomes.push(summary(await openbuy.evaluate(checkout(), { amount: 1_000, clientKey: '203.0.113.7' })));
    }
    expect(outcomes.slice(0, 5)).toEqual(Array(5).fill('needs_approval'));
    expect(outcomes.slice(5)).toEqual(['429 rate_limited', '429 rate_limited']);
    // Another client is not affected.
    expect(summary(await openbuy.evaluate(checkout(), { amount: 1_000, clientKey: '198.51.100.2' }))).toBe('needs_approval');
  });

  it('a mandate can only lower the limits', async () => {
    const { openbuy, cloudflare } = await setup();
    const mandate = { source: 'custom', perPurchaseMax: 15_000, currency: 'EUR', verified: true } as const;

    const within = await openbuy.evaluate(await cloudflare.sign(checkout()), { amount: 10_000, mandates: [mandate] });
    expect(summary(within)).toBe('allow');
    expect(within.limits).toMatchObject({ autoApproveMax: 15_000, blockAbove: 15_000 });

    // €200 would pass the store's rules, but the person only authorized €150.
    const above = await openbuy.evaluate(await cloudflare.sign(checkout()), { amount: 20_000, mandates: [mandate] });
    expect(summary(above)).toBe('403 mandate_exceeded');

    // A generous mandate does not raise the store's €300 auto-approve limit.
    const generous = { ...mandate, perPurchaseMax: 90_000 };
    const grey = await openbuy.evaluate(await cloudflare.sign(checkout()), { amount: 34_000, mandates: [generous] });
    expect(summary(grey)).toBe('needs_approval');
  });

  it('rejects expired, wrong-currency and wrong-merchant mandates', async () => {
    const { openbuy, cloudflare } = await setup();
    const evaluate = async (mandate: object) =>
      summary(
        await openbuy.evaluate(await cloudflare.sign(checkout()), {
          amount: 1_000,
          mandates: [{ source: 'custom', verified: true, ...mandate }],
        }),
      );
    expect(await evaluate({ expiresAt: '2020-01-01T00:00:00Z' })).toBe('403 mandate_expired');
    expect(await evaluate({ perPurchaseMax: 5_000, currency: 'USD' })).toBe('403 mandate_currency_mismatch');
    expect(await evaluate({ merchants: ['Another store'] })).toBe('403 mandate_merchant_mismatch');
    expect(await evaluate({ merchants: ['demo STORE'] })).toBe('allow');
  });

  it('enforces the monthly limit once spend is recorded', async () => {
    const { openbuy, cloudflare } = await setup();
    for (let i = 0; i < 3; i++) {
      const decision = await openbuy.evaluate(await cloudflare.sign(checkout()), { amount: 30_000, clientKey: `c${i}` });
      expect(summary(decision)).toBe('allow');
      await openbuy.recordSpend(decision);
    }
    // €900 spent: another €300 would pass €1,000.
    const fourth = await openbuy.evaluate(await cloudflare.sign(checkout()), { amount: 30_000, clientKey: 'c4' });
    expect(summary(fourth)).toBe('403 monthly_limit');
  });

  it('asks the reviewer only about unclear cases, and in advise mode never lets it decide', async () => {
    const agent = await createTestAgent();
    const seen: string[] = [];
    const openbuy = createOpenbuy({
      merchant: 'Demo store',
      trustedAgents: [agent.trusted({ keys: true })],
      review: {
        mode: 'advise',
        reviewer: (signals) => {
          seen.push(signals.purchase.amount);
          return { model: 'test-model', answers: { resale: 0.98, burst: 0.98 } };
        },
      },
    });
    expect(summary(await openbuy.evaluate(await agent.sign(checkout()), { amount: 10_000 }))).toBe('allow');
    expect(summary(await openbuy.evaluate(await agent.sign(checkout()), { amount: 90_000 }))).toBe('403 over_limit');
    const grey = await openbuy.evaluate(await agent.sign(checkout()), { amount: 40_000 });
    expect(summary(grey)).toBe('needs_approval');
    expect(grey.review).toMatchObject({ mode: 'advise', model: 'test-model', verdict: 'refuse', applied: false });
    expect(seen).toEqual(['400.00 EUR']);
  });

  it('requires the amount at checkout and validates the rules', async () => {
    const { openbuy } = await setup();
    await expect(openbuy.evaluate(checkout())).rejects.toThrow(TypeError);
    expect(() =>
      createOpenbuy({ merchant: 'x', policy: { verified: { autoApproveMax: 9, blockAbove: 1 } } }),
    ).toThrow(RangeError);
  });
});

describe('debugging and the attempt log', () => {
  it('explains a decision without printing the payment credential', async () => {
    const { openbuy, cloudflare } = await setup();
    const acp = new Request('https://store.test/checkout_sessions/cs_1/complete', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'api-version': '2026-04-17', 'idempotency-key': 'idem-1' },
      body: JSON.stringify({ payment_data: { instrument: { credential: { type: 'spt', token: 'spt_secret_123' } } } }),
    });
    const decision = await openbuy.evaluate(await cloudflare.sign(acp), { amount: 20_000 });
    expect(decision.intent).toMatchObject({ protocol: 'acp', sessionId: 'cs_1', idempotencyKey: 'idem-1' });
    expect(decision.payment).toEqual({ type: 'stripe_spt', token: 'spt_secret_123' });

    const trace = explainDecision(decision);
    expect(trace).toContain('ALLOW');
    expect(trace).toContain('cf-agent.test');
    expect(trace).not.toContain('spt_secret_123');
    expect((await openbuy.listDecisions())[0]?.attemptId).toBe(decision.attemptId);
  });
});
