import { describe, expect, it } from 'vitest';
import {
  approvalGuidance,
  approvalResponse,
  chatReviewer,
  confirmationFor,
  createOpenbuy,
  detectStage,
  generateReceiptKey,
  guidanceFor,
  jevReviewer,
  money,
  orderReference,
  rejectResponse,
  reviewVerdict,
  type Decision,
  type RejectDecision,
  type ReviewMode,
  type ReviewSignals,
  type ReviewVerdict,
} from '../src/index.ts';
import { createTestAgent } from '../src/testing.ts';

const summary = (d: Decision) => (d.outcome === 'reject' ? `${d.status} ${d.code}` : d.outcome);
const checkout = (body: unknown = {}) =>
  new Request('https://store.test/api/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
/** A reviewer's answer: the chance that the purchase is abuse or a mistake. */
const says = (risk: number): ReviewVerdict => ({ model: 'test-model', risk });

async function storeWith(mode: ReviewMode, verdict: ReviewVerdict, policy = {}) {
  const agent = await createTestAgent();
  const seen: ReviewSignals[] = [];
  const openbuy = createOpenbuy({
    merchant: 'Demo store',
    trustedAgents: [agent.trusted({ keys: true })],
    policy,
    review: {
      mode,
      reviewer: (signals) => {
        seen.push(signals);
        return verdict;
      },
    },
  });
  return { agent, openbuy, seen };
}

describe('review: the thresholds are fixed, so the same answer gives the same verdict', () => {
  it('approves up to 10% risk, refuses from 90%, and asks the person for everything in between', () => {
    expect(reviewVerdict(0.05, 'amount')).toBe('approve');
    expect(reviewVerdict(0.1, 'amount')).toBe('approve');
    expect(reviewVerdict(0.11, 'amount')).toBe('ask');
    expect(reviewVerdict(0.8, 'amount')).toBe('ask');
    expect(reviewVerdict(0.9, 'amount')).toBe('refuse');
  });

  it('never approves an unknown agent, or a store that asks every time', () => {
    expect(reviewVerdict(0, 'unknown_agent')).toBe('ask');
    expect(reviewVerdict(0, 'always_ask')).toBe('ask');
    expect(reviewVerdict(0.98, 'unknown_agent')).toBe('refuse');
  });

  it('takes your own thresholds', () => {
    expect(reviewVerdict(0.2, 'amount', { approveBelow: 0.25 })).toBe('approve');
    expect(reviewVerdict(0.7, 'amount', { refuseAt: 0.6 })).toBe('refuse');
  });
});

describe('review in decide mode', () => {
  it('pays without asking when the model sees no sign of abuse', async () => {
    const { agent, openbuy } = await storeWith('decide', says(0.05));
    const decision = await openbuy.evaluate(await agent.sign(checkout()), { amount: money(340), description: 'Headphones' });
    expect(summary(decision)).toBe('allow');
    expect(decision.review).toEqual({ mode: 'decide', model: 'test-model', risk: 0.05, verdict: 'approve', applied: true });
    expect(decision.checks.at(-1)).toEqual({
      check: 'review',
      passed: true,
      detail: 'test-model: 5% chance of abuse or a mistake. Paid without asking the person.',
    });
  });

  it('refuses when the model sees clear signs of abuse, without telling the agent the number', async () => {
    const { agent, openbuy } = await storeWith('decide', says(0.95));
    const decision = await openbuy.evaluate(await agent.sign(checkout()), { amount: money(340) });
    expect(summary(decision)).toBe('403 declined_by_review');
    const body = await rejectResponse(decision as RejectDecision).json();
    expect(JSON.stringify(body)).not.toMatch(/0\.95|95%|abuse/);
    expect(body.guidance.action).toBe('ask_person');
  });

  it('asks the person when the model is not sure', async () => {
    const { agent, openbuy } = await storeWith('decide', says(0.4));
    const decision = await openbuy.evaluate(await agent.sign(checkout()), { amount: money(340) });
    expect(summary(decision)).toBe('needs_approval');
    expect(decision.review).toMatchObject({ verdict: 'ask', applied: false });
  });

  it('cannot raise a limit: a blocked purchase stays blocked and the model is not even asked', async () => {
    const { agent, openbuy, seen } = await storeWith('decide', says(0));
    expect(summary(await openbuy.evaluate(await agent.sign(checkout()), { amount: money(650) }))).toBe('403 over_limit');
    expect(summary(await openbuy.evaluate(await agent.sign(checkout()), { amount: money(120) }))).toBe('allow');
    expect(seen).toHaveLength(0);
  });

  it('cannot approve an unsigned agent, however sure it is', async () => {
    const { openbuy, seen } = await storeWith('decide', says(0));
    const decision = await openbuy.evaluate(checkout(), { amount: money(50) });
    expect(summary(decision)).toBe('needs_approval');
    expect(decision.review).toMatchObject({ verdict: 'ask', applied: false });
    expect(seen[0]?.agent).toEqual({ identity: 'unknown, sent no signature' });
  });

  it('cannot approve when the store asks the person for every purchase', async () => {
    const { agent, openbuy } = await storeWith('decide', says(0), { verified: { alwaysAsk: true } });
    expect(summary(await openbuy.evaluate(await agent.sign(checkout()), { amount: money(20) }))).toBe('needs_approval');
  });

  it('is off by default, even with a reviewer', async () => {
    const agent = await createTestAgent();
    let asked = 0;
    const openbuy = createOpenbuy({
      merchant: 'Demo store',
      trustedAgents: [agent.trusted({ keys: true })],
      review: { reviewer: () => (asked++, says(0)) },
    });
    expect(summary(await openbuy.evaluate(await agent.sign(checkout()), { amount: money(340) }))).toBe('needs_approval');
    expect(asked).toBe(0);
  });

  it('shows the model the facts of the checkout, and no personal data', async () => {
    const { agent, openbuy, seen } = await storeWith('advise', says(0.3));
    await openbuy.evaluate(await agent.sign(checkout({ buyer: { name: 'Ada Lovelace', email: 'ada@example.com' } })), {
      amount: money(340),
      description: 'Noise-cancelling headphones',
      ip: '203.0.113.9',
      location: { country: 'ES', city: 'Madrid', lat: 40.4, lon: -3.7 },
    });
    expect(seen[0]).toMatchObject({
      store: 'Demo store',
      purchase: { amount: '340.00 EUR', description: 'Noise-cancelling headphones', protocol: 'direct' },
      rules: {
        asks_the_person_because: '340.00 EUR is above the 300.00 EUR auto-approve limit',
        pays_without_asking_up_to: '300.00 EUR',
        blocks_above: '500.00 EUR',
      },
      agent: { identity: 'verified by signature', signature_tag: 'web-bot-auth' },
      spent: { today: '0.00 EUR', this_month: '0.00 EUR' },
      buyer_named: true,
      request_from: { country: 'ES', city: 'Madrid' },
    });
    const sent = JSON.stringify(seen[0]);
    for (const secret of ['Ada', 'ada@example.com', '203.0.113.9']) expect(sent).not.toContain(secret);
  });
});

describe('review through the Openbuy account', () => {
  /** A fake platform whose Settings switch the review on, and whose model sees no abuse. */
  function platform(mode: string | undefined, verdict: unknown = says(0.03)) {
    const reviews: unknown[] = [];
    const fetch: typeof globalThis.fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith('/api/v1/policy')) return Response.json(mode ? { review: { mode } } : {});
      if (url.endsWith('/api/v1/review')) {
        reviews.push(JSON.parse(String(init?.body)));
        return verdict === 'down' ? new Response(null, { status: 503 }) : Response.json(verdict);
      }
      return new Response(null, { status: 204 });
    };
    return { fetch, reviews };
  }
  async function connected(fetch: typeof globalThis.fetch, review?: { mode: ReviewMode }) {
    const agent = await createTestAgent();
    const openbuy = createOpenbuy({
      merchant: 'Demo store',
      account: { apiKey: 'ob_test_key', endpoint: 'https://platform.test' },
      trustedAgents: [agent.trusted({ keys: true })],
      fetch,
      ...(review ? { review } : {}),
    });
    return { agent, openbuy };
  }

  it('is switched on from the account’s Settings, with no reviewer or model key in the store', async () => {
    const { fetch, reviews } = platform('decide');
    const { agent, openbuy } = await connected(fetch);
    const decision = await openbuy.evaluate(await agent.sign(checkout()), { amount: money(340) });
    expect(summary(decision)).toBe('allow');
    expect(reviews).toHaveLength(1);
    expect(reviews[0]).toMatchObject({ signals: { purchase: { amount: '340.00 EUR' } } });
  });

  it('the account’s setting wins over the code, in both directions', async () => {
    const off = platform('off');
    const a = await connected(off.fetch, { mode: 'decide' });
    expect(summary(await a.openbuy.evaluate(await a.agent.sign(checkout()), { amount: money(340) }))).toBe('needs_approval');
    expect(off.reviews).toHaveLength(0);
  });

  it('asks the person when Openbuy’s model is unreachable', async () => {
    const { fetch } = platform('decide', 'down');
    const { agent, openbuy } = await connected(fetch);
    const decision = await openbuy.evaluate(await agent.sign(checkout()), { amount: money(340) });
    expect(summary(decision)).toBe('needs_approval');
    expect(decision.checks.at(-1)?.detail).toBe('The review failed: Openbuy answered 503. The person is asked instead.');
  });
});

describe('the model clients', () => {
  const signals = { store: 'Demo store' } as ReviewSignals;
  const context = { abortSignal: new AbortController().signal };

  const jevAnswer = (noul: number) => ({
    model: 'typesafe/jev-1.14-20261014',
    answers: { abuse: { type: 'noul', noul } },
    usage: { input_tokens: 400, output_tokens: 30 },
  });

  it('jevReviewer asks Jev through OpenRouter: one typed yes/no question, a probability back', async () => {
    let sent: { url: string; auth: string | null; body: Record<string, any> } | undefined;
    const reviewer = jevReviewer({
      apiKey: 'or_key',
      fetch: async (input, init) => {
        sent = { url: String(input), auth: new Headers(init?.headers).get('authorization'), body: JSON.parse(String(init?.body)) };
        return Response.json(jevAnswer(0.05));
      },
    });
    expect(await reviewer(signals, context)).toEqual({ model: 'typesafe/jev-1.14-20261014', risk: 0.05 });
    expect(sent?.url).toBe('https://openrouter.ai/api/alpha/decisions');
    expect(sent?.auth).toBe('Bearer or_key');
    expect(sent?.body.model).toBe('typesafe/jev-1.14'); // a pinned version, not the moving alias
    expect(sent?.body.state).toEqual(signals);
    expect(sent?.body.questions.abuse.type).toBe('noul');
    expect(sent?.body.questions.abuse.instructions).toContain('signs of abuse, fraud or a mistake');
  });

  it('jevReviewer can ask TypeSafe directly', async () => {
    let sent: { url: string; model: string } | undefined;
    const reviewer = jevReviewer({
      apiKey: 'ts_key',
      via: 'typesafe',
      fetch: async (input, init) => {
        sent = { url: String(input), model: JSON.parse(String(init?.body)).model };
        return Response.json(jevAnswer(0.5));
      },
    });
    await reviewer(signals, context);
    expect(sent).toEqual({ url: 'https://api.typesafe.ai/v1/systemone', model: 'jev-latest' });
  });

  it('jevReviewer throws on an error status or a refusal, so the person is asked', async () => {
    const down = jevReviewer({ apiKey: 'k', fetch: async () => new Response(null, { status: 429 }) });
    await expect(down(signals, context)).rejects.toThrow('Jev answered 429');
    const refused = jevReviewer({ apiKey: 'k', fetch: async () => Response.json({ answers: { abuse: { type: 'refusal' } } }) });
    await expect(refused(signals, context)).rejects.toThrow('Jev did not answer the question (refusal)');
  });

  it('chatReviewer asks at temperature 0 for one probability', async () => {
    let body: Record<string, any> | undefined;
    const reviewer = chatReviewer({
      apiKey: 'or_key',
      model: 'openai/gpt-6-luna',
      samples: 1,
      fetch: async (input, init) => {
        expect(String(input)).toBe('https://openrouter.ai/api/v1/chat/completions');
        body = JSON.parse(String(init?.body));
        return Response.json({ model: 'openai/gpt-6-luna', choices: [{ message: { content: '{"risk": 0.07}' } }] });
      },
    });
    expect(await reviewer(signals, context)).toEqual({ model: 'openai/gpt-6-luna', risk: 0.07 });
    expect(body?.temperature).toBe(0);
  });

  it('chatReviewer asks three times and averages: samples that disagree end in "ask the person"', async () => {
    const answers = ['{"risk":0.04}', '{"risk":0.9}', '{"risk":0.05}'];
    let calls = 0;
    const reviewer = chatReviewer({
      apiKey: 'k',
      model: 'm',
      fetch: async () => Response.json({ model: 'm', choices: [{ message: { content: answers[calls++ % 3] } }] }),
    });
    const verdict = await reviewer(signals, context);
    expect(calls).toBe(3);
    expect(verdict.model).toBe('m ×3');
    expect(verdict.risk).toBeCloseTo(0.33, 2);
    expect(reviewVerdict(verdict.risk, 'amount')).toBe('ask');
  });

  it('chatReviewer throws when the model does not answer with a number', async () => {
    const reviewer = chatReviewer({
      apiKey: 'k',
      model: 'm',
      fetch: async () => Response.json({ choices: [{ message: { content: 'I think you should approve it.' } }] }),
    });
    await expect(reviewer(signals, context)).rejects.toThrow();
  });
});

describe('guidance: what the store tells the agent', () => {
  async function decide(amount: number, policy = {}) {
    const agent = await createTestAgent();
    const openbuy = createOpenbuy({ merchant: 'Demo store', trustedAgents: [agent.trusted({ keys: true })], policy });
    return { openbuy, decision: await openbuy.evaluate(await agent.sign(checkout()), { amount }) };
  }

  it('a blocked purchase: tell the person, they can buy it themselves', async () => {
    const { decision } = await decide(money(650));
    const body = await rejectResponse(decision as RejectDecision).json();
    expect(body.guidance).toEqual({
      message: 'The store does not let an agent make this purchase: 650.00 EUR is above the 500.00 EUR limit.',
      action: 'ask_person',
      next: 'Tell the person. They can buy it themselves on the store’s site, or pick something else.',
      can_retry: false,
    });
  });

  it('needs the person’s OK: wait, nothing is charged yet', async () => {
    const { openbuy, decision } = await decide(money(340));
    expect(guidanceFor(decision)).toMatchObject({ action: 'wait_for_approval', can_retry: false });
    expect(guidanceFor(decision).message).toContain('340.00 EUR is above the 300.00 EUR auto-approve limit');

    const approval = await openbuy.requestApproval(decision);
    const pending = await approvalResponse(approval).json();
    expect(pending.guidance.action).toBe('wait_for_approval');
    const declined = await openbuy.resolveApproval(approval.id, 'declined');
    expect(approvalGuidance(declined)).toMatchObject({ action: 'stop', message: 'The person declined the payment. Nothing was charged.' });
  });

  it('a daily limit can be retried later; an unsigned agent at a signed-only store cannot', async () => {
    const { decision } = await decide(money(200), { verified: { dailyLimit: money(100) } });
    expect(guidanceFor(decision)).toMatchObject({ action: 'retry_later', can_retry: true });

    const openbuy = createOpenbuy({ merchant: 'Demo store', policy: { unknown: 'block' } });
    expect(guidanceFor(await openbuy.evaluate(checkout(), { amount: money(20) }))).toMatchObject({ action: 'stop', can_retry: false });
  });

  it('an allowed purchase: nothing to do', async () => {
    const { decision } = await decide(money(120));
    expect(guidanceFor(decision).action).toBe('proceed');
  });
});

describe('confirmation: what the person is told after paying', () => {
  async function paid(amount: number, approve = false) {
    const agent = await createTestAgent();
    const { privateJwk } = await generateReceiptKey();
    const openbuy = createOpenbuy({ merchant: 'Northwind Books', trustedAgents: [agent.trusted({ keys: true })], receiptSigningKey: privateJwk });
    const decision = await openbuy.evaluate(await agent.sign(checkout()), { amount, description: 'Mediterranean cookbook' });
    let approval;
    if (approve) {
      const asked = await openbuy.requestApproval(decision);
      approval = await openbuy.resolveApproval(asked.id, 'approved', { method: 'bank-code' });
    }
    return openbuy.issueReceipt(decision, {
      priceCharged: amount,
      paymentRef: '2c28f79e-be01-4734-b493-4fb37c5f16f7',
      paymentProvider: 'obp',
      ...(approval ? { approval } : {}),
    });
  }

  it('gives an order reference a person can use, not the bank’s id', async () => {
    const receipt = await paid(money(35));
    const confirmation = confirmationFor(receipt, { paidWith: 'bank transfer', receiptUrl: 'https://store.test/receipt/1' });
    expect(confirmation.reference).toMatch(/^OB-[0-9A-F]{4}-[0-9A-F]{4}$/);
    expect(confirmation.reference).toBe(orderReference(receipt.receipt));
    expect(confirmation).toMatchObject({
      message: `Paid: Mediterranean cookbook for 35.00 EUR at Northwind Books, by bank transfer. The order reference is ${confirmation.reference}.`,
      store: 'Northwind Books',
      item: 'Mediterranean cookbook',
      amount: '35.00 EUR',
      paid_with: 'bank transfer',
      approved_by: 'store rules',
      receipt_url: 'https://store.test/receipt/1',
      payment_reference: '2c28f79e-be01-4734-b493-4fb37c5f16f7',
    });
    expect(confirmation.message).not.toContain('2c28f79e');
    expect(confirmation.keep).toContain(`Quote ${confirmation.reference} to Northwind Books`);
  });

  it('says when the person approved it, and tells them to ask for the receipt when there is no link', async () => {
    const confirmation = confirmationFor(await paid(money(340), true));
    expect(confirmation.approved_by).toBe('person');
    expect(confirmation.receipt_url).toBeUndefined();
    expect(confirmation.keep).toContain('ask the store for it');
  });

  it('the item is part of the signed receipt', async () => {
    const receipt = await paid(money(35));
    expect(receipt.receipt.description).toBe('Mediterranean cookbook');
  });
});

describe('stage detection', () => {
  it('reads ACP and UCP checkout paths as checkout', () => {
    expect(detectStage('https://store.test/checkout_sessions/cs_1/complete')).toBe('checkout'); // ACP
    expect(detectStage('https://store.test/checkout-sessions/cs_1/complete')).toBe('checkout'); // UCP
    expect(detectStage('https://store.test/api/checkout')).toBe('checkout');
    expect(detectStage('https://store.test/cart')).toBe('cart');
    expect(detectStage('https://store.test/products')).toBe('browse');
  });
});
