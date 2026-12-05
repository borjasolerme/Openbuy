import { describe, expect, it } from 'vitest';
import { createOpenbuy, money, type AccountEvent } from '../src/index.ts';
import { createTestAgent } from '../src/testing.ts';

/** A fake Openbuy platform: serves one account's guardrails and collects its events. */
function fakePlatform(apiKey: string) {
  const events: AccountEvent[] = [];
  let policy: unknown = { verified: { autoApproveMax: money(400) } };
  let store: { name: string } | undefined;
  let up = true;
  let policyReads = 0;
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (!up) throw new TypeError('fetch failed');
    if (new Headers(init?.headers).get('authorization') !== `Bearer ${apiKey}`) return new Response(null, { status: 401 });
    if (url === 'https://platform.test/api/v1/policy') {
      policyReads++;
      return Response.json(store ? { ...(policy as object), store } : policy);
    }
    if (url === 'https://platform.test/api/v1/events' && init?.method === 'POST') {
      events.push(JSON.parse(String(init.body)));
      return new Response(null, { status: 204 });
    }
    return new Response(null, { status: 404 });
  };
  return {
    fetch,
    events,
    setPolicy: (next: unknown) => (policy = next),
    setStore: (next: { name: string } | undefined) => (store = next),
    setUp: (value: boolean) => (up = value),
    reads: () => policyReads,
  };
}

const checkout = (body: unknown = {}) =>
  new Request('https://store.test/api/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('connecting to an Openbuy account', () => {
  async function setup() {
    let nowMs = Date.parse('2026-12-05T10:00:00Z');
    const platform = fakePlatform('ob_test_key');
    const agent = await createTestAgent();
    const openbuy = createOpenbuy({
      merchant: 'Demo store',
      trustedAgents: [agent.trusted({ keys: true })],
      account: { apiKey: 'ob_test_key', endpoint: 'https://platform.test/', refreshMs: 60_000 },
      fetch: platform.fetch,
      now: () => nowMs,
    });
    const buy = async (amount: number) => openbuy.evaluate(await agent.sign(checkout(), { now: nowMs }), { amount });
    return { openbuy, platform, buy, advance: (ms: number) => (nowMs += ms) };
  }

  it("applies the account's guardrails instead of the defaults", async () => {
    const { openbuy, buy } = await setup();
    expect((await buy(money(340))).outcome).toBe('allow'); // €400 auto-approve from the account, not €300
    expect(openbuy.policy.verified.autoApproveMax).toBe(40_000);
  });

  it('picks up changes made in the dashboard at the next refresh', async () => {
    const { platform, buy, advance } = await setup();
    await buy(money(10));
    platform.setPolicy({ verified: { autoApproveMax: money(100) } });
    advance(30_000);
    expect((await buy(money(340))).outcome).toBe('allow'); // still cached
    advance(30_000);
    expect((await buy(money(340))).outcome).toBe('needs_approval'); // refreshed
    expect(platform.reads()).toBe(2);
  });

  it('keeps working when Openbuy is down or sends a bad policy', async () => {
    const { platform, buy, advance } = await setup();
    await buy(money(10));
    platform.setUp(false);
    advance(60_000);
    expect((await buy(money(340))).outcome).toBe('allow'); // last good guardrails
    platform.setUp(true);
    platform.setPolicy({ verified: { autoApproveMax: -5 } });
    advance(60_000);
    expect((await buy(money(340))).outcome).toBe('allow');
  });

  it('falls back to the policy in code until the account can be read', async () => {
    const platform = fakePlatform('ob_test_key');
    platform.setUp(false);
    const agent = await createTestAgent();
    const openbuy = createOpenbuy({
      merchant: 'Demo store',
      trustedAgents: [agent.trusted({ keys: true })],
      policy: { verified: { autoApproveMax: money(50) } },
      account: { apiKey: 'ob_test_key', endpoint: 'https://platform.test' },
      fetch: platform.fetch,
    });
    expect((await openbuy.evaluate(await agent.sign(checkout()), { amount: money(100) })).outcome).toBe('needs_approval');
  });

  it('reports what was bought and where the request came from', async () => {
    const { openbuy, platform } = await setup();
    await openbuy.evaluate(checkout(), {
      amount: money(20),
      description: 'Mechanical keyboard',
      location: { country: 'US', city: 'San Francisco', lat: 37.77, lon: -122.42 },
    });
    await flush();
    expect(platform.events.at(-1)).toMatchObject({
      type: 'decision',
      description: 'Mechanical keyboard',
      location: { country: 'US', city: 'San Francisco', lat: 37.77, lon: -122.42 },
      agentStatus: 'unknown',
    });
  });

  it('uses the store name set in the account, and the one in code until then', async () => {
    const { openbuy, platform, advance } = await setup();
    expect(openbuy.merchantName()).toBe('Demo store'); // nothing read yet
    platform.setStore({ name: 'Ada’s Shop' });
    await openbuy.evaluate(checkout(), { amount: money(5) }); // first policy read
    expect(openbuy.merchantName()).toBe('Ada’s Shop');
    platform.setStore(undefined);
    advance(60_000);
    await openbuy.evaluate(checkout(), { amount: money(5) }); // next refresh: no name set
    expect(openbuy.merchantName()).toBe('Demo store');
  });

  it('reports who the purchase is for and the checks that decided it', async () => {
    const { openbuy, platform } = await setup();
    await openbuy.evaluate(checkout({ buyer: { first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com', phone_number: '+353 1 234' } }), {
      amount: money(20),
    });
    await flush();
    const event = platform.events.at(-1);
    expect(event).toMatchObject({ type: 'decision', buyer: { name: 'Ada Lovelace', email: 'ada@example.com' } });
    expect(event?.type === 'decision' && event.checks?.map((c) => c.check)).toEqual(expect.arrayContaining(['identity', 'rules']));
    expect(JSON.stringify(event)).not.toContain('+353'); // phone numbers are not kept
  });

  it('reports decisions and approvals to the dashboard, without payment credentials', async () => {
    const { openbuy, platform, buy } = await setup();
    const decision = await buy(money(450));
    const approval = await openbuy.requestApproval(decision);
    await openbuy.resolveApproval(approval.id, 'declined');
    await flush();
    expect(platform.events).toEqual([
      expect.objectContaining({ type: 'decision', attemptId: decision.attemptId, outcome: 'needs_approval', amount: 45_000, agent: 'agent.test' }),
      expect.objectContaining({ type: 'approval', attemptId: decision.attemptId, status: 'declined' }),
    ]);

    const acp = new Request('https://store.test/checkout_sessions/cs_1/complete', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'api-version': '2026-04-17', 'idempotency-key': 'k' },
      body: JSON.stringify({ payment_data: { instrument: { credential: { type: 'spt', token: 'spt_secret' } } } }),
    });
    await openbuy.evaluate(acp, { amount: money(10) });
    await flush();
    expect(JSON.stringify(platform.events)).not.toContain('spt_secret');
  });
});
