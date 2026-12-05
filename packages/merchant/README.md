# @openbuy/merchant

The SDK a store installs to accept purchases from AI agents.

It runs on your server. For every request it tells you one of three things:
**allow** it, **ask the person** first, or **reject** it. It works the same way
whichever agent protocol the request uses.

> **Status:** early. The 5 checks, signature verification and receipts work and
> are tested. Payments are yours to make. See [Known gaps](#known-gaps) before
> relying on it. Not published to npm yet.

## Install

```sh
npm install @openbuy/merchant
```

Needs Node.js 22 or later. ESM only. The one runtime dependency is
[`http-message-sig`](https://www.npmjs.com/package/http-message-sig) (RFC 9421).

## Quickstart

Create the client once:

```ts
import { createOpenbuy } from '@openbuy/merchant';

export const openbuy = createOpenbuy({
  merchant: 'Demo store',
  trustedAgents: [{ name: 'chatgpt.com', origin: 'https://chatgpt.com' }],
});
```

Check each checkout. This is a web-standard `Request` handler, so it works in
Next.js, Hono, Bun and Deno as written:

```ts
import { rejectResponse } from '@openbuy/merchant';
import { openbuy } from './openbuy';

export async function POST(request: Request) {
  const decision = await openbuy.evaluate(request, {
    amount: 34_000, // your price, in cents. Never an amount sent by the agent.
    clientKey: request.headers.get('x-forwarded-for') ?? undefined, // who to rate-limit
  });

  if (decision.outcome === 'reject') return rejectResponse(decision); // 401, 403 or 429
  if (decision.outcome === 'needs_approval') {
    // Ask the person (bank challenge, 3-D Secure), then charge.
    return Response.json({ status: 'needs_approval' }, { status: 202 });
  }
  // 'allow': charge now, then count it against the monthly limit.
  await openbuy.recordSpend(decision);
  return Response.json({ status: 'approved' });
}
```

## The 5 checks

`evaluate()` runs these in order and records each one on the decision:

| # | Check | What it does | Fails with |
| - | ----- | ------------ | ---------- |
| 1 | Rate limit | More than 5 checkout attempts in 10 s blocks the client for 60 s | `429 rate_limited` |
| 2 | Who are you? | Verifies the HTTP Message Signature against your trusted agents | `401 invalid_signature`, `untrusted_agent`, `replayed_signature`, `body_binding_mismatch` |
| 3 | Stage | Browse, cart or checkout. A browsing signature can't pay | `403 tag_not_allowed` |
| 4 | Rules | Your limits, lowered by any mandate | `403 over_limit`, `monthly_limit`, `mandate_*` |
| 5 | Risk | Your hook, called for grey cases. Advisory only | never |

Default rules, in cents (override with `rules` and `unknownAgentRules`):

| Agent | Pays at once | Needs the person's OK | Blocked | Per month |
| ----- | ------------ | --------------------- | ------- | --------- |
| Verified | up to €300 | €300 to €500 | above €500 | €1,000 |
| Unknown (no signature) | never | up to €300 | above €300 | €300 |

A request with **no** signature is not an error: it is an unknown agent with
lower limits. A request with a **bad** signature is always rejected.

## Protocols

The five protocols answer different questions, so they combine instead of
competing. The SDK translates each one into a single model, and the checks only
read that model.

| Question | Protocols | In the model |
| -------- | --------- | ------------ |
| Who is the agent? | Web Bot Auth, Visa Trusted Agent Protocol, Mastercard Agent Pay | `AgentIdentity` |
| What did the person authorize? | AP2 mandates, ACP allowance, Stripe Shared Payment Token limits | `Mandate` |
| How is the checkout done? | ACP (`/checkout_sessions`), UCP carrying AP2, your own endpoint | `CheckoutIntent` |
| What does it pay with? | Stripe SPT (`spt_…`), network tokens, AP2 payment mandate | `PaymentCredential` |

**One verifier for three protocols.** Web Bot Auth, Visa TAP and Mastercard
Agent Pay are all [RFC 9421](https://www.rfc-editor.org/rfc/rfc9421.html)
signatures with different parameters. The signature's `tag` picks the profile:

| Tag | Used by | Allowed at | Must sign | Nonce | Longest validity |
| --- | ------- | ---------- | --------- | ----- | ---------------- |
| `web-bot-auth` | Web Bot Auth | any stage | `@authority`, plus `signature-agent` when sent | checked if sent | 24 h |
| `agent-browser-auth` | Visa TAP, Mastercard Agent Pay | browse, cart | `@authority`, `@path` | required | 8 min |
| `agent-payer-auth` | Visa TAP, Mastercard Agent Pay | any stage | `@authority`, `@path` | required | 8 min |

Add or change tags with `signatureProfiles`.

**Both `Signature-Agent` formats are accepted.** Cloudflare verifies the string
form (`"https://agent.example"`) and rejects the dictionary form from later
IETF drafts (`sig1="https://agent.example"`). Agents send either, so the SDK
reads both.

### Trusting agents

Only agents you list are accepted:

```ts
createOpenbuy({
  merchant: 'Demo store',
  trustedAgents: [
    // Sends Signature-Agent: keys come from https://chatgpt.com/.well-known/http-message-signatures-directory
    { name: 'chatgpt.com', origin: 'https://chatgpt.com' },
    // A card network registry: no Signature-Agent, so give the directory URL or the keys
    { name: 'visa-agents', network: 'visa', directoryUrl: 'https://…' },
    { name: 'my-agent', keys: [{ kty: 'OKP', crv: 'Ed25519', x: '…' }] },
  ],
});
```

Key directories are fetched over HTTPS and cached for an hour.

### Mandates

A mandate is what the person authorized. **It can only make limits stricter:**
the effective limit is the minimum of your rules and every mandate present. A
€900 mandate does not raise your €300 auto-approve limit; a €150 mandate lowers
it. An expired mandate, one in another currency, or one for another merchant
rejects the checkout.

- **AP2 v0.2.** Checkout and Payment mandates, each open or closed, as SD-JWTs.
  Found automatically in a UCP body (`ap2.checkout_mandate` and payment
  instrument tokens), or read one yourself with `readAp2Mandates(sdJwt)`.
- **ACP.** `mandateFromAcpAllowance(allowance)`.
- **Stripe.** `mandateFromStripeSpt(token)` for a Shared Payment Token you
  retrieved from Stripe.

Pass mandates you obtained yourself with `evaluate(request, { mandates })`.

## Receipts

After a payment, sign a receipt recording who bought, under which limits and
mandates, who approved, and what was charged:

```ts
import { createOpenbuy, generateReceiptKey, verifyReceipt } from '@openbuy/merchant';

const { privateJwk, publicJwk } = await generateReceiptKey(); // once; keep privateJwk secret
const openbuy = createOpenbuy({ merchant: 'Demo store', receiptSigningKey: privateJwk });

const signed = await openbuy.issueReceipt(decision, {
  approval: { by: 'auto' },
  priceShown: 34_000,
  priceCharged: 34_000,
  paymentRef: 'pi_123',
  paymentProvider: 'stripe',
});
await verifyReceipt(signed, publicJwk); // true
```

The signature is Ed25519 over the receipt's canonical JSON.

## Debugging

Every decision carries the result of each check. `explainDecision` prints it:

```ts
import { createOpenbuy, explainDecision } from '@openbuy/merchant';

createOpenbuy({
  merchant: 'Demo store',
  onDecision: (decision) => console.log(explainDecision(decision)),
});
```

```
REJECT 403 over_limit: 600.00 EUR is above the 500.00 EUR limit
  attempt  8c1f… at 2026-12-05T10:30:00.000Z
  agent    mc-agent (mastercard-agent-pay, tag agent-payer-auth, key poqk…)
  intent   checkout 600.00 EUR via direct
  limits   auto ≤ 30000, block > 50000, month 100000
  ✓ rate_limit 1 of 5 attempts in the window
  ✓ identity   mc-agent verified with mastercard-agent-pay (tag agent-payer-auth)
  ✓ stage      checkout
  ✗ rules      600.00 EUR is above the 500.00 EUR limit
```

Payment credentials are never printed. The SDK itself never logs: it only calls
your `onDecision`. `openbuy.listDecisions()` returns the recent attempts.

## Testing

`@openbuy/merchant/testing` gives you an agent that signs requests like a real
one, with no network:

```ts
import { createOpenbuy } from '@openbuy/merchant';
import { createTestAgent, directoryFetch } from '@openbuy/merchant/testing';

const agent = await createTestAgent({ origin: 'https://agent.test' });
const openbuy = createOpenbuy({
  merchant: 'Demo store',
  trustedAgents: [agent.trusted()],
  fetch: directoryFetch(agent), // serves the agent's key directory
});

const request = new Request('https://store.test/checkout', { method: 'POST' });
const decision = await openbuy.evaluate(await agent.sign(request), { amount: 20_000 });
// decision.outcome === 'allow'
```

`createTestAgent({ signatureAgent })` takes `'string'`, `'dictionary'` or
`'none'` (a card-network agent). `agent.sign(request, { tag })` signs with any
tag.

## Extending it

| Option | For |
| ------ | --- |
| `store` | Where limits, nonces and the attempt log live. Implement `OpenbuyStore` over Redis or a database when you run more than one server process. The default is in memory. |
| `signatureProfiles` | New or changed signature tags. |
| `risk` | Your risk model, called for checkouts that need approval. |
| `rules`, `unknownAgentRules`, `rateLimit` | Your limits. |
| `fetch`, `now` | Injected in tests. |

## Errors

Nothing an agent sends makes `evaluate()` throw. Bad signatures, limits and
mandates come back as a `reject` decision with a stable `code`.

The SDK throws only for programming errors, with built-in types: `TypeError`
(a missing `amount` at checkout, no `merchant`, no `receiptSigningKey`) and
`RangeError` (`autoApproveMax` above `blockAbove`).

## In production

- **Pass your own price.** `amount` must come from your catalogue.
- **Pass `clientKey`** (the client IP). Without it every caller shares one rate-limit bucket.
- **Use a shared `store`** with several instances or serverless functions.
  With the in-memory default, limits and replay protection hold per process only.
- **Call `recordSpend`** after each successful payment, or the monthly limit never fills.

## Known gaps

- **AP2 signatures are not verified.** The SDK reads what a mandate says
  (`verified: false`) but does not check the issuer signature, key binding or
  `sd_hash` chain. Safe for limits, since mandates only restrict; not proof of
  approval.
- **Visa body objects are bound, not verified.** `agenticConsumer` and
  `agenticPaymentContainer` must repeat the HTTP signature's `nonce` and key,
  but their own signatures are not checked: the public spec does not define how
  to serialize them.
- **Key directory responses are not signature-checked.** They are trusted
  because they come over HTTPS from an origin you listed.
- **ACP** has no idempotency store or order webhooks yet. `Idempotency-Key` is
  read and returned on the decision.
- **Mastercard Agent Pay.** The SDK uses the tags Cloudflare documents for both
  networks (`agent-browser-auth`, `agent-payer-auth`). Our research notes
  mention `agent-pay-auth` for Mastercard, but no public source confirms it; add
  it with `signatureProfiles` if Mastercard's spec requires it. Registering an
  agent or getting agentic tokens needs Mastercard onboarding: there is no
  public API.
- **Visa** has not published its final key directory URL. Set `directoryUrl`
  or `keys` on the trusted agent.
- **Ed25519 only**, with `alg="ed25519"` exactly. RSA-PSS is not supported.
  Visa's sample agent (`keyId` in camelCase, `rsa-pss-sha256`) is rejected.
- **A mandate's total budget** is applied as the monthly limit, not tracked per mandate.
- **No license yet**, and not published to npm.

## Design practices

The API follows the [Azure SDK TypeScript guidelines](https://azure.github.io/azure-sdk/typescript_design.html)
where they apply to a small library:

- Options bags named `<Name>Options`; `abortSignal` on calls that may use the network.
- Type declarations shipped; no namespaces, no `const enum`, string unions for codes.
- Built-in error types for misuse; expected outcomes are values, not exceptions.
- No logging dependency and no global state; `sideEffects: false`.
- One small runtime dependency.

## Sources

- Web Bot Auth: [Cloudflare docs](https://developers.cloudflare.com/bots/reference/bot-verification/web-bot-auth/),
  [RFC 9421](https://www.rfc-editor.org/rfc/rfc9421.html)
- Visa TAP and Mastercard Agent Pay: [Cloudflare, "Securing agentic commerce"](https://blog.cloudflare.com/secure-agentic-commerce/),
  [visa/trusted-agent-protocol](https://github.com/visa/trusted-agent-protocol),
  [Mastercard agentic commerce guide](https://developer.mastercard.com/merchant-cloud/documentation/tutorials-and-guides/agentic-commerce-guide/21/)
- AP2 v0.2: [specification](https://ap2-protocol.org/ap2/specification/),
  [UCP AP2 mandates extension](https://ucp.dev/specification/payment/extensions/ap2-mandates/)
- ACP 2026-04-17: [agentic-commerce-protocol](https://github.com/agentic-commerce-protocol/agentic-commerce-protocol)
