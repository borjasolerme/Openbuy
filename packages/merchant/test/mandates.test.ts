import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createOpenbuy, MandateVerificationError, readAp2Mandates, type MandateIssuer } from '../src/index.ts';
import { createTestAgent } from '../src/testing.ts';

/**
 * Mandate chains made by AP2's own reference SDK (code/sdk/python/ap2/sdk,
 * see `reference_commit`), not by us: if our verifier agrees with it on these
 * tokens, it reads AP2 the way AP2 writes it. Public keys only.
 */
const fixture = JSON.parse(readFileSync(new URL('./fixtures/ap2-reference-chains.json', import.meta.url), 'utf8')) as {
  generated_at: number;
  issuer: MandateIssuer;
  chains: Record<'open_only' | 'two_tokens_sd_hash' | 'two_tokens_issuer_jwt_hash' | 'three_tokens' | 'closed_signed_by_undelegated_key', string>;
};
const { chains, issuer } = fixture;
const nowMs = fixture.generated_at * 1000;
const read = (chain: string, options: { issuers?: MandateIssuer[]; nowMs?: number } = {}) =>
  readAp2Mandates(chain, { issuers: [issuer], nowMs, ...options });

/** Change one character in the middle of a base64url segment. */
const flip = (text: string, at: number) => text.slice(0, at) + (text[at] === 'A' ? 'B' : 'A') + text.slice(at + 1);

describe('AP2 mandate chains, against the reference SDK', () => {
  it('verifies an open mandate signed by a listed issuer', async () => {
    expect(await read(chains.open_only)).toEqual([
      {
        source: 'ap2',
        kind: 'mandate.payment.open.1',
        verified: true,
        issuer: 'Demo wallet',
        perPurchaseMax: 40_000,
        currency: 'EUR',
        merchants: ['Volt Electronics', 'volt-electronics'],
      },
    ]);
  });

  it('verifies a closed mandate bound by sd_hash and by issuer_jwt_hash', async () => {
    for (const chain of [chains.two_tokens_sd_hash, chains.two_tokens_issuer_jwt_hash]) {
      const mandates = await read(chain);
      expect(mandates.map((m) => [m.kind, m.verified, m.perPurchaseMax])).toEqual([
        ['mandate.payment.open.1', true, 40_000],
        ['mandate.payment.1', true, 34_000],
      ]);
      expect(mandates[1]).toMatchObject({ id: 'tx_headphones_1', issuer: 'Demo wallet' });
    }
  });

  it('verifies a three-token chain delegated twice', async () => {
    const mandates = await read(chains.three_tokens);
    expect(mandates.map((m) => m.kind)).toEqual(['mandate.payment.open.1', 'mandate.payment.open.1', 'mandate.payment.1']);
    expect(mandates.every((m) => m.verified)).toBe(true);
  });

  it('refuses a closed mandate signed by a key the open one did not delegate', async () => {
    await expect(read(chains.closed_signed_by_undelegated_key)).rejects.toThrow('Token 1: the signature does not verify');
  });

  it('refuses a chain whose first token was changed after it was signed', async () => {
    const [jwt, ...rest] = chains.open_only.split('~');
    const [header, payload, signature] = (jwt as string).split('.') as [string, string, string];
    const tampered = [`${header}.${flip(payload, 20)}.${signature}`, ...rest].join('~');
    await expect(read(tampered)).rejects.toThrow(MandateVerificationError);
  });

  it('refuses a disclosure swapped for another one', async () => {
    // A disclosure that the signed payload does not list counts for nothing: the mandate disappears.
    const parts = chains.open_only.split('~');
    const forged = Buffer.from(JSON.stringify(['salt', { vct: 'mandate.payment.open.1', constraints: [] }])).toString('base64url');
    const swapped = [parts[0], parts[1], forged, ''].join('~');
    expect(await read(swapped)).toEqual([]);
  });

  it('refuses a closed mandate that is not bound to the open one', async () => {
    // The closed token of one chain, after the open token of another: its sd_hash no longer matches.
    const [open] = chains.two_tokens_sd_hash.split('~~');
    const [, closed] = chains.two_tokens_issuer_jwt_hash.split('~~');
    const parts = (open as string).split('~');
    const otherOpen = [flip(parts[0] as string, (parts[0] as string).length - 5), ...parts.slice(1)].join('~');
    await expect(read(`${otherOpen}~${closed}`)).rejects.toThrow(MandateVerificationError);
  });

  it('refuses a token issued in the future', async () => {
    const tenMinutesEarlier = nowMs - 10 * 60 * 1000;
    await expect(read(chains.two_tokens_sd_hash, { nowMs: tenMinutesEarlier })).rejects.toThrow('issued in the future');
  });

  it('reads, but does not verify, a chain from an issuer the store does not list', async () => {
    const stranger = { name: 'Someone else', keys: [{ ...issuer.keys[0], kid: 'another-key' } as JsonWebKey] };
    const mandates = await read(chains.two_tokens_sd_hash, { issuers: [stranger] });
    expect(mandates.map((m) => [m.kind, m.verified, m.issuer])).toEqual([
      ['mandate.payment.open.1', false, undefined],
      ['mandate.payment.1', false, undefined],
    ]);
  });

  it('reads without verifying when no issuers are listed', async () => {
    const mandates = await readAp2Mandates(chains.closed_signed_by_undelegated_key);
    expect(mandates.map((m) => m.verified)).toEqual([false, false]);
  });
});

describe('AP2 mandates in a checkout', () => {
  const ucpCheckout = (mandate: string) =>
    new Request('https://store.test/checkout-sessions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ap2: { checkout_mandate: mandate } }),
    });

  async function setup() {
    const agent = await createTestAgent();
    const openbuy = createOpenbuy({
      merchant: 'Volt Electronics',
      trustedAgents: [agent.trusted({ keys: true })],
      mandateIssuers: [issuer],
      now: () => nowMs,
    });
    return { agent, openbuy };
  }

  it('applies a verified closed mandate: €340 authorized, €340 charged', async () => {
    const { agent, openbuy } = await setup();
    const decision = await openbuy.evaluate(await agent.sign(ucpCheckout(chains.two_tokens_sd_hash), { now: nowMs }), {
      amount: 34_000,
    });
    expect(decision.outcome).not.toBe('reject');
    expect(decision.mandates.map((m) => m.verified)).toEqual([true, true]);
    expect(decision.intent.protocol).toBe('ucp');
  });

  it('refuses more than the closed mandate authorized', async () => {
    const { agent, openbuy } = await setup();
    const decision = await openbuy.evaluate(await agent.sign(ucpCheckout(chains.two_tokens_sd_hash), { now: nowMs }), {
      amount: 35_000,
    });
    expect(decision).toMatchObject({ outcome: 'reject', code: 'mandate_exceeded' });
  });

  it('refuses a forged chain from a listed issuer, and tells the agent to ask the person', async () => {
    const { agent, openbuy } = await setup();
    const decision = await openbuy.evaluate(
      await agent.sign(ucpCheckout(chains.closed_signed_by_undelegated_key), { now: nowMs }),
      { amount: 34_000 },
    );
    expect(decision).toMatchObject({ outcome: 'reject', status: 403, code: 'mandate_invalid' });
    expect(decision.outcome === 'reject' && decision.reason).toContain('does not verify');
  });
});
