# @openbuy/merchant

The SDK a store installs to accept purchases from AI agents.

It runs on your server. For every request it tells you one of three things:
**allow** it, **ask the person** first, or **reject** it. It works the same way
whichever agent protocol the request uses.

> **Status:** early. The checks, signature verification, approvals and receipts
> work and are tested. Payments are yours to make. See [Known gaps](#known-gaps)
> before relying on it. Not published to npm yet.

## Install

```sh
npm install @openbuy/merchant
```

Needs Node.js 22 or later. ESM only. The one runtime dependency is
[`http-message-sig`](https://www.npmjs.com/package/http-message-sig) (RFC 9421).

## Quickstart

Create the client once, with your rules:

```ts
import { createOpenbuy, definePolicy, money } from '@openbuy/merchant';

export const openbuy = createOpenbuy({
  merchant: 'Demo store',
  trustedAgents: [{ name: 'chatgpt.com', origin: 'https://chatgpt.com' }],
  policy: definePolicy({
    verified: { autoApproveMax: money(300), blockAbove: money(500), monthlyLimit: money(1000) },
  }),
});
```

Check each checkout. This is a web-standard `Request` handler, so it works in
Next.js, Hono, Bun and Deno as written:

```ts
import { approvalResponse, rejectResponse } from '@openbuy/merchant';
import { openbuy } from './openbuy';

export async function POST(request: Request) {
  const decision = await openbuy.evaluate(request, {
    amount: 34_000, // your price, in cents. Never an amount sent by the agent.
    ip: request.headers.get('x-forwarded-for') ?? undefined, // rate-limits; kept only as a hash
  });

  if (decision.outcome === 'reject') return rejectResponse(decision); // 401, 403, 422 or 429
  if (decision.outcome === 'needs_approval') {
    const approval = await openbuy.requestApproval(decision); // see "Asking the person"
    return approvalResponse(approval); // 202
  }
  // 'allow': charge now, then count it against the limits.
  await openbuy.recordSpend(decision);
  return Response.json({ status: 'approved' });
}
```

## Your rules: the policy

A store decides how much to accept and when to ask the person in one `policy`.
It is plain data, validated and frozen by `definePolicy`. Every field is
optional and falls back to the default.

```ts
import { definePolicy, money } from '@openbuy/merchant';

const policy = definePolicy({
  version: '2026-12', // your label, written on every decision and receipt

  // Agents whose signature verified
  verified: {
    autoApproveMax: money(300), // up to €300: pay at once
    blockAbove: money(500), // above €500: blocked. In between: ask the person
    monthlyLimit: money(1000),
    dailyLimit: money(600), // optional
    alwaysAsk: false, // true: ask for every purchase
  },

  // Agents that sent no signature. Give them lower limits, or refuse them:
  unknown: 'block',

  // Overrides for one trusted agent, by name
  agents: {
    'chatgpt.com': { autoApproveMax: money(100) },
    'some-bot': 'block',
  },

  currencies: ['EUR'], // default 'any'
  approvalTimeoutMs: 10 * 60_000, // how long the person has to answer
  badSignatureWhileBrowsing: 'allow', // a bad signature still gets 401 at checkout
  rateLimit: { max: 5, windowMs: 10_000, blockMs: 60_000 },
});
```

| Setting | Default | Meaning |
| ------- | ------- | ------- |
| `verified.autoApproveMax` | €300 | At or below: pay without asking |
| `verified.blockAbove` | €500 | Above: blocked. Between the two: ask the person |
| `verified.monthlyLimit` | €1,000 | Per calendar month (UTC) |
| `verified.dailyLimit` | none | Per day (UTC) |
| `verified.alwaysAsk` | `false` | Ask the person for every purchase |
| `unknown` | never auto-approved, blocked above €300, €300 per month | Limits for unsigned agents, or `'block'` |
| `agents` | `{}` | Per-agent overrides of `verified`, or `'block'` |
| `currencies` | `'any'` | Accepted ISO 4217 codes |
| `approvalTimeoutMs` | 10 minutes | Then the approval is `expired` |
| `badSignatureWhileBrowsing` | `'allow'` | Keep the catalogue and cart open for a bad signature |
| `rateLimit` | 5 attempts in 10 s, blocked 60 s | Check 1 |

Amounts are integers in minor units; `money(300)` is `30000`.

**Decisions are deterministic.** A decision depends only on the policy, the
request and what was already spent: no model, no randomness. The rules are a
pure function you can call yourself to preview or test a policy:

```ts
import { decideCheckout } from '@openbuy/merchant';

decideCheckout(policy, { agent: 'verified', amount: money(340), currency: 'EUR' });
// { outcome: 'needs_approval', reason: '340.00 EUR is above the 300.00 EUR auto-approve limit', limits: {…} }
```

## Every case

What `evaluate()` answers, with the default policy. Each row has a test.

| Case | Outcome | HTTP | Code |
| ---- | ------- | ---- | ---- |
| Verified agent, up to €300 | allow | 200 | |
| Verified agent, €300 to €500 | needs approval | 202 | |
| Verified agent, above €500 | reject | 403 | `over_limit` |
| Unknown agent (no signature), up to €300 | needs approval | 202 | |
| Unknown agent, above €300 | reject | 403 | `over_limit` |
| Unknown agent, policy says `unknown: 'block'` | reject | 401 | `signature_required` |
| The purchase would pass the monthly or daily limit | reject | 403 | `monthly_limit`, `daily_limit` |
| Agent blocked in `policy.agents` | reject | 403 | `agent_blocked` |
| Currency the store doesn't sell in | reject | 403 | `currency_not_accepted` |
| More than 5 checkout attempts in 10 s | reject | 429 | `rate_limited` |
| Fake, tampered or expired signature at checkout | reject | 401 | `invalid_signature` |
| Signed by an agent the store doesn't trust | reject | 401 | `untrusted_agent` |
| The same signature used twice | reject | 401 | `replayed_signature` |
| Bad signature while browsing or in the cart | allow | 200 | (catalogue and cart stay open) |
| A browsing signature used to pay | reject | 403 | `tag_not_allowed` |
| Visa body objects not bound to the signature | reject | 401 | `body_binding_mismatch` |
| Amount above what a mandate allows | reject | 403 | `mandate_exceeded` |
| Mandate expired, in another currency, or for another store | reject | 403 | `mandate_expired`, `mandate_currency_mismatch`, `mandate_merchant_mismatch` |
| Same `Idempotency-Key`, same request | the first decision again, `replayed: true` | | |
| Same `Idempotency-Key`, different request | reject | 422 | `idempotency_conflict` |
| The person says Yes | approved | 200 | |
| The person says No | declined | 402 | `approval_declined` |
| The person doesn't answer in 10 minutes | expired | 402 | `approval_expired` |

## The 5 checks

`evaluate()` runs these in order and records each one on the decision:

| # | Check | What it does | Fails with |
| - | ----- | ------------ | ---------- |
| 1 | Rate limit | More than 5 checkout attempts in 10 s blocks the client for 60 s | `429 rate_limited` |
| 2 | Who are you? | Verifies the HTTP Message Signature against your trusted agents | `401 invalid_signature`, `untrusted_agent`, `replayed_signature`, `body_binding_mismatch` |
| 3 | Stage | Browse, cart or checkout. A browsing signature can't pay | `403 tag_not_allowed` |
| 4 | Rules | Your policy, lowered by any mandate | `401 signature_required`, `403 over_limit`, `monthly_limit`, `daily_limit`, `agent_blocked`, `currency_not_accepted`, `mandate_*` |
| 5 | Risk | Your hook, called for grey cases. Advisory only | never |

Before check 2, a repeated `Idempotency-Key` returns the first decision again
(`replayed: true`) instead of evaluating and logging the request a second time,
so you can answer a retry without charging twice. The
same key with a different request is rejected with `422 idempotency_conflict`.
Keys are remembered for 24 hours.

A request with **no** signature is not an error: it is an unknown agent with
lower limits (or refused, with `unknown: 'block'`). A request with a **bad**
signature is always rejected at checkout.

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

| Protocol | By | Documentation |
| -------- | -- | ------------- |
| **Web Bot Auth** | Cloudflare, proposed as an IETF standard | [Cloudflare docs](https://developers.cloudflare.com/bots/reference/bot-verification/web-bot-auth/) · [architecture draft](https://datatracker.ietf.org/doc/draft-meunier-web-bot-auth-architecture/) · [key directory draft](https://datatracker.ietf.org/doc/draft-meunier-http-message-signatures-directory/) · [RFC 9421](https://www.rfc-editor.org/rfc/rfc9421.html) |
| **Trusted Agent Protocol** | Visa, with Cloudflare | [Visa Developer](https://developer.visa.com/capabilities/trusted-agent-protocol) · [reference implementation](https://github.com/visa/trusted-agent-protocol) · [Cloudflare overview](https://blog.cloudflare.com/secure-agentic-commerce/) |
| **Agent Pay** | Mastercard | [agentic commerce guide](https://developer.mastercard.com/merchant-cloud/documentation/tutorials-and-guides/agentic-commerce-guide/21/) · [scaling agentic commerce with trust](https://www.mastercard.com/us/en/news-and-trends/stories/2025/scaling-agentic-commerce-with-trust.html) |
| **ACP** (Agentic Commerce Protocol) | OpenAI and Stripe | [specification](https://github.com/agentic-commerce-protocol/agentic-commerce-protocol) · [agenticcommerce.dev](https://www.agenticcommerce.dev/) · [Stripe docs](https://docs.stripe.com/agentic-commerce) · [Shared Payment Tokens](https://docs.stripe.com/agentic-commerce/concepts/shared-payment-tokens) |
| **AP2** (Agent Payments Protocol) | Google | [site](https://ap2-protocol.org/) · [specification](https://ap2-protocol.org/ap2/specification/) · [source](https://github.com/google-agentic-commerce/AP2) · [UCP extension](https://ucp.dev/specification/payment/extensions/ap2-mandates/) |

The same information is exported as `PROTOCOLS`, with what the SDK supports for
each, so you can show it in your own docs or admin.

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

## Asking the person

When a decision is `needs_approval`, ask the person however you do it (a bank
challenge, 3-D Secure, your own page) and record the answer:

```ts
const approval = await openbuy.requestApproval(decision); // pending, expires in 10 minutes

// The person answered:
await openbuy.resolveApproval(approval.id, 'approved', { method: 'bank-challenge' }); // or 'declined'

// The agent asks again:
const current = await openbuy.getApproval(approval.id);
return approvalResponse(current); // 202 pending · 402 declined or expired · 200 approved
```

An approval nobody answered within `policy.approvalTimeoutMs` is `expired`. No
timer runs: the status is worked out from the clock when it is read. Answering
an approval that is no longer pending changes nothing.

## Receipts

After a payment, sign a receipt recording who bought, under which policy and
mandates, who approved, and what was charged:

```ts
import { createOpenbuy, generateReceiptKey, verifyReceipt } from '@openbuy/merchant';

const { privateJwk, publicJwk } = await generateReceiptKey(); // once; keep privateJwk secret
const openbuy = createOpenbuy({ merchant: 'Demo store', receiptSigningKey: privateJwk });

const signed = await openbuy.issueReceipt(decision, {
  priceCharged: 34_000,
  paymentRef: 'pi_123',
  paymentProvider: 'stripe',
  approval, // required when the decision was needs_approval
});
await verifyReceipt(signed, publicJwk); // true
```

The receipt holds the agent and the key it signed with, the policy version and
limits, the mandates, who gave the OK, the price shown and the price charged,
and the IP hash. The signature is Ed25519 over the receipt's canonical JSON.

Two guards are built in: a `needs_approval` decision gets a receipt only with
its approved approval, and `priceCharged` can never be above the price that was
evaluated.

For a dispute, `openbuy.disputeEvidence(signed)` returns one JSON document: the
signed receipt, the public key that verifies it, how to verify it, and a
one-paragraph summary for a human reviewer.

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
  policy   1: auto ≤ 30000, block > 50000, month 100000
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
| `policy` | Your rules. See [Your rules: the policy](#your-rules-the-policy). |
| `store` | Where limits, nonces, approvals, idempotency keys and the attempt log live. Implement `OpenbuyStore` over Redis or a database when you run more than one server process. The default is in memory. |
| `signatureProfiles` | New or changed signature tags. |
| `risk` | Your risk model, called for checkouts that need approval. It is advisory: recorded on the decision, never able to allow or block. |
| `ipHashSalt` | Keeps IP hashes comparable across restarts and servers. |
| `fetch`, `now` | Injected in tests. |

## Errors

Nothing an agent sends makes `evaluate()` throw. Bad signatures, limits and
mandates come back as a `reject` decision with a stable `code`.

The SDK throws only for programming errors, with built-in types: `TypeError`
(a missing `amount` at checkout, no `merchant`, no `receiptSigningKey`, a
receipt without its approval) and `RangeError` (a policy with `autoApproveMax`
above `blockAbove`, charging more than the price evaluated).

## In production

- **Pass your own price.** `amount` must come from your catalogue.
- **Pass `ip`** (or your own `clientKey`). Without it every caller shares one
  rate-limit bucket. The IP is kept only as a salted hash.
- **Use a shared `store`** with several instances or serverless functions.
  With the in-memory default, limits, replay protection and approvals hold per
  process only.
- **Call `recordSpend`** after each successful payment, or the daily and monthly limits never fill.
- **Version your policy.** `policy.version` is written on every decision and
  receipt, so you can tell later which rules decided.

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
- **ACP** has no order webhooks yet. `Idempotency-Key` replays are handled for
  decisions; replaying your own HTTP response for a repeated key is still yours.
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
- **Limits are per agent, not per person.** The SDK doesn't know which customer
  an agent acts for yet, so one agent's spend is one bucket.
- **No license yet**, and not published to npm.

## Design practices

The API follows the [Azure SDK TypeScript guidelines](https://azure.github.io/azure-sdk/typescript_design.html)
where they apply to a small library:

- Options bags named `<Name>Options`; `abortSignal` on calls that may use the network.
- Configuration is validated once, up front, and frozen.
- Type declarations shipped; no namespaces, no `const enum`, string unions for codes.
- Built-in error types for misuse; expected outcomes are values, not exceptions.
- No logging dependency and no global state; `sideEffects: false`.
- One small runtime dependency.
- Changes are recorded in [CHANGELOG.md](CHANGELOG.md), following semantic versioning.

## Sources

- Web Bot Auth: [Cloudflare docs](https://developers.cloudflare.com/bots/reference/bot-verification/web-bot-auth/),
  [RFC 9421](https://www.rfc-editor.org/rfc/rfc9421.html)
- Visa TAP and Mastercard Agent Pay: [Cloudflare, "Securing agentic commerce"](https://blog.cloudflare.com/secure-agentic-commerce/),
  [visa/trusted-agent-protocol](https://github.com/visa/trusted-agent-protocol),
  [Mastercard agentic commerce guide](https://developer.mastercard.com/merchant-cloud/documentation/tutorials-and-guides/agentic-commerce-guide/21/)
- AP2 v0.2: [specification](https://ap2-protocol.org/ap2/specification/),
  [UCP AP2 mandates extension](https://ucp.dev/specification/payment/extensions/ap2-mandates/)
- ACP 2026-04-17: [agentic-commerce-protocol](https://github.com/agentic-commerce-protocol/agentic-commerce-protocol)
