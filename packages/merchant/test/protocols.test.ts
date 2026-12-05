import { describe, expect, it } from 'vitest';
import {
  createOpenbuy,
  generateReceiptKey,
  MandateVerificationError,
  mandateFromAcpAllowance,
  mandateFromStripeSpt,
  parseSignatureAgent,
  readAp2Mandates,
  readBuyer,
  verifyReceipt,
} from '../src/index.ts';
import { createTestAgent } from '../src/testing.ts';

const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const sha256 = async (text: string) =>
  Buffer.from(await crypto.subtle.digest('SHA-256', Buffer.from(text, 'ascii'))).toString('base64url');

/** Build an unsigned SD-JWT whose mandate is hidden behind a disclosure, as in the AP2 examples. */
async function sdJwt(mandate: object): Promise<string> {
  const disclosure = b64(['salt-1', mandate]);
  const payload = { iss: 'https://wallet.test', _sd_alg: 'sha-256', delegate_payload: [{ '...': await sha256(disclosure) }] };
  return `${b64({ alg: 'ES256', typ: 'sd+jwt' })}.${b64(payload)}.sig~${disclosure}~`;
}

describe('Signature-Agent', () => {
  it('parses the string form and the dictionary form', () => {
    expect(parseSignatureAgent('"https://agent.test"')).toEqual({ format: 'string', url: 'https://agent.test' });
    const dict = parseSignatureAgent('sig1="https://a.test";type=directory, sig2="https://b.test"');
    expect(dict.format).toBe('dictionary');
    expect(dict.format === 'dictionary' && [...dict.byLabel]).toEqual([
      ['sig1', 'https://a.test'],
      ['sig2', 'https://b.test'],
    ]);
  });

  it('rejects malformed values', () => {
    expect(() => parseSignatureAgent('https://agent.test')).toThrow(SyntaxError);
    expect(() => parseSignatureAgent('"https://agent.test')).toThrow(SyntaxError);
  });
});

describe('AP2 mandates', () => {
  it('reads an open payment mandate: amount range, budget and expiry', async () => {
    const token = await sdJwt({
      vct: 'mandate.payment.open.1',
      exp: 2_000_000_000,
      constraints: [
        { type: 'payment.amount_range', max: 30_000, currency: 'EUR' },
        { type: 'payment.budget', max: 100_000, currency: 'EUR' },
      ],
    });
    expect(await readAp2Mandates(token)).toEqual([
      {
        source: 'ap2',
        kind: 'mandate.payment.open.1',
        verified: false,
        expiresAt: '2033-05-18T03:33:20.000Z',
        perPurchaseMax: 30_000,
        totalMax: 100_000,
        currency: 'EUR',
      },
    ]);
  });

  it('reads a closed payment mandate and an allowed-merchants constraint', async () => {
    const closed = await sdJwt({
      vct: 'mandate.payment.1',
      transaction_id: 'tx-1',
      payee: { name: 'Demo store', domain_name: 'store.test' },
      payment_amount: { amount: 27_999, currency: 'EUR' },
    });
    expect((await readAp2Mandates(closed))[0]).toMatchObject({
      perPurchaseMax: 27_999,
      currency: 'EUR',
      merchants: ['Demo store', 'store.test'],
      id: 'tx-1',
    });

    // The allowed merchants are not disclosed: the constraint must match nothing.
    const hidden = await sdJwt({
      vct: 'mandate.checkout.open.1',
      constraints: [{ type: 'checkout.allowed_merchants', allowed: [{ '...': 'undisclosed-digest' }] }],
    });
    expect((await readAp2Mandates(hidden))[0]?.merchants).toEqual([]);
  });

  it('applies a UCP checkout mandate found in the request body', async () => {
    const agent = await createTestAgent();
    const openbuy = createOpenbuy({ merchant: 'Demo store', trustedAgents: [agent.trusted({ keys: true })] });
    const mandate = await sdJwt({
      vct: 'mandate.payment.open.1',
      constraints: [{ type: 'payment.amount_range', max: 10_000, currency: 'EUR' }],
    });
    const request = new Request('https://store.test/api/checkout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ap2: { checkout_mandate: mandate } }),
    });
    const decision = await openbuy.evaluate(await agent.sign(request), { amount: 20_000 });
    expect(decision).toMatchObject({ outcome: 'reject', code: 'mandate_exceeded', intent: { protocol: 'ucp' } });
  });

  it('throws on something that is not an SD-JWT', async () => {
    await expect(readAp2Mandates('not-a-token')).rejects.toThrow(MandateVerificationError);
  });
});

describe('ACP and Stripe mandates', () => {
  it('converts an ACP allowance and Stripe SPT usage limits', () => {
    expect(
      mandateFromAcpAllowance({ max_amount: 2_000, currency: 'usd', expires_at: '2030-01-01T00:00:00Z', merchant_id: 'acme' }),
    ).toEqual({
      source: 'acp',
      kind: 'allowance',
      perPurchaseMax: 2_000,
      currency: 'usd',
      expiresAt: '2030-01-01T00:00:00Z',
      merchants: ['acme'],
      verified: false,
    });
    expect(mandateFromStripeSpt({ id: 'spt_1', usage_limits: { max_amount: 5_000, currency: 'eur' } })).toEqual({
      source: 'stripe-spt',
      kind: 'usage_limits',
      id: 'spt_1',
      perPurchaseMax: 5_000,
      currency: 'eur',
      verified: true,
    });
  });
});

describe('receipts', () => {
  it('signs a receipt that verifies, and fails once altered', async () => {
    const agent = await createTestAgent();
    const { privateJwk, publicJwk } = await generateReceiptKey();
    const openbuy = createOpenbuy({
      merchant: 'Demo store',
      trustedAgents: [agent.trusted({ keys: true })],
      receiptSigningKey: privateJwk,
    });
    const request = new Request('https://store.test/api/checkout', { method: 'POST' });
    const decision = await openbuy.evaluate(await agent.sign(request), { amount: 12_000 });

    const signed = await openbuy.issueReceipt(decision, {
      priceCharged: 12_000,
      paymentRef: 'pi_123',
      paymentProvider: 'stripe',
    });
    expect(signed.receipt).toMatchObject({
      merchant: 'Demo store',
      attemptId: decision.attemptId,
      approval: { by: 'auto' },
      priceShown: 12_000,
      priceCharged: 12_000,
      policyVersion: '1',
    });
    expect(await verifyReceipt(signed, publicJwk)).toBe(true);

    const altered = { ...signed, receipt: { ...signed.receipt, priceCharged: 1 } };
    expect(await verifyReceipt(altered, publicJwk)).toBe(false);
  });
});

describe('buyer', () => {
  const request = (body: unknown) =>
    new Request('https://store.test/api/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  it('reads ACP buyers and plain buyers, and ignores everything else', () => {
    expect(readBuyer({ buyer: { first_name: ' Ada ', last_name: 'Lovelace', email: 'ada@example.com' } })).toEqual({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
    });
    expect(readBuyer({ buyer: { name: 'Grace Hopper' } })).toEqual({ name: 'Grace Hopper' });
    expect(readBuyer({ buyer: { phone_number: '+1 555' } })).toBeUndefined();
    expect(readBuyer({ buyer: 'Ada' })).toBeUndefined();
    expect(readBuyer(null)).toBeUndefined();
  });

  it('puts the buyer on the decision, and the store\'s own customer wins', async () => {
    const openbuy = createOpenbuy({ merchant: 'Test store' });
    const claimed = await openbuy.evaluate(request({ buyer: { name: 'Ada Lovelace' } }), { stage: 'checkout', amount: 1_000 });
    expect(claimed.buyer).toEqual({ name: 'Ada Lovelace' });

    const known = await openbuy.evaluate(request({ buyer: { name: 'Someone else' } }), {
      stage: 'checkout',
      amount: 1_000,
      buyer: { name: 'Grace Hopper', email: 'grace@example.com' },
    });
    expect(known.buyer).toEqual({ name: 'Grace Hopper', email: 'grace@example.com' });

    const none = await openbuy.evaluate(request({}), { stage: 'checkout', amount: 1_000 });
    expect(none.buyer).toBeUndefined();
  });
});
