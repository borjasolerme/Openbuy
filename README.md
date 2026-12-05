# Openbuy

Openbuy lets AI agents pay in a store on a person's behalf, within limits that
person set, and keeps proof of every purchase.

The diagram's colors show who does each step:
🟨 person · 🟪 AI agent · 🟦 store + Openbuy · 🟩 OBP bank or Stripe · 🟧 dashboard.

```mermaid
---
config:
  flowchart:
    wrappingWidth: 600
---
flowchart TB
    G0["0 · The store owner, once<br/>sets the guardrails in the dashboard<br/>≤ €300 pays · €300–500 asks · #gt; €500 blocks<br/>optional: a decision model for unclear cases"]
    P0["The person asks their agent to buy<br/>and gives it a budget<br/>(demo: a €1,000 wallet)"]
    A1["AI agent<br/>(ChatGPT, Claude or the demo agent)<br/>sends the signed request<br/>(Web Bot Auth, Ed25519)"]

    subgraph MW["@openbuy/merchant#nbsp;—#nbsp;5#nbsp;checks#nbsp;on#nbsp;the#nbsp;store's#nbsp;server#nbsp;(1‑4#nbsp;deterministic)"]
        direction LR
        C1["1 · Rate limit<br/>#gt;5 attempts in 10 s<br/>→ 429 + block"]
        C2["2 · Who are you?<br/>Web Bot Auth sig.<br/>unsigned → ask OK<br/>(details below ↓)"]
        C3["3 · Stage<br/>/products → browse<br/>/cart → cart<br/>/checkout → pay"]
        C4["4 · Rules<br/>≤ €300 → pay<br/>€300–500 → needs OK<br/>#gt; €500 → block"]
        C5["5 · Review (optional)<br/>Jev: chance of abuse?<br/>unclear cases only<br/>never overrules the rules"]
    end

    D{"Result?"}
    B1["The store charges, with its own provider<br/>OBP: bank transfer (transaction request)<br/>Stripe: PaymentIntent"]
    H1["Waiting for the person<br/>Stripe: the card is held (capture_method: manual)<br/>OBP: nothing moves yet"]
    P1["Bank app on the phone<br/>(demo: a popup in the agent's chat)<br/>«Pay €340 to Volt Electronics?»<br/>[ Yes + code ]   [ No ]"]
    X1["No, or no answer in 10 min<br/>Stripe: the hold is cancelled<br/>nothing is charged"]
    R6["6 · Signed receipt (JSON, Ed25519)<br/>agent · key used · mandates · rules version<br/>who gave the OK · item<br/>price shown and charged · payment reference"]
    A2["Response to the agent<br/>200 + confirmation for the person:<br/>order reference · amount · receipt link"]
    A402["Response to the agent<br/>402 + guidance: nothing was charged"]
    A401["Response to the agent<br/>401 · fake or expired signature<br/>403 · over a limit · 429 · too many attempts<br/>+ guidance: what to tell the person"]
    Q1["Dashboard, live<br/>every attempt: agent · amount · result · reason<br/>3D globe with arcs · payment details"]
    Q2["If a dispute arrives<br/>the store downloads the evidence (JSON):<br/>signed receipt + public key + full log<br/>and submits it itself to Stripe or its bank"]

    G0 -.->|"the SDK reads them<br/>every minute, no deploy"| MW
    P0 -->|"«buy the headphones»"| A1
    A1 -->|"POST /checkout<br/>€340, signed"| MW
    C1 --> C2 --> C3 --> C4 --> C5
    MW --> D
    D -->|"allowed: ≤ €300,<br/>or the review saw no risk"| B1
    D -->|"needs OK: €300–500"| H1
    D -->|"refused"| A401
    H1 --> P1
    P1 -->|"Yes + code<br/>(sandbox: 123)"| B1
    P1 -->|"No, or no answer"| X1
    X1 --> A402
    B1 -->|"paid"| R6
    R6 --> A2
    D -->|"every decision is reported"| Q1
    R6 -->|"receipt and log, kept"| Q1
    Q1 -->|"Download JSON"| Q2

    classDef person fill:#ffec99,stroke:#1e1e1e,color:#1e1e1e
    classDef agent fill:#d0bfff,stroke:#1e1e1e,color:#1e1e1e
    classDef store fill:#a5d8ff,stroke:#1e1e1e,color:#1e1e1e
    classDef bank fill:#b2f2bb,stroke:#1e1e1e,color:#1e1e1e
    classDef dash fill:#ffd8a8,stroke:#1e1e1e,color:#1e1e1e
    classDef decision fill:#fff3bf,stroke:#1e1e1e,color:#1e1e1e
    class P0,P1 person
    class A1,A2,A401,A402 agent
    class C1,C2,C3,C4,C5,R6 store
    class B1,H1,X1 bank
    class G0,Q1,Q2 dash
    class D decision
    style MW fill:#e7f5ff,stroke:#1971c2,stroke-dasharray:5 5,color:#1971c2
    linkStyle 8,12 stroke:#2f9e44,color:#2f9e44
    linkStyle 10,13 stroke:#e03131,color:#e03131
    linkStyle 9 stroke:#e8590c,color:#e8590c
```

## How it works

Openbuy lets an AI agent (ChatGPT, Claude or a demo agent) pay in a store on a
person's behalf, within limits the store sets, and keeps proof of every purchase.
Five actors take part: the person, the AI agent, the store running Openbuy, the
bank (OBP) or Stripe, and the dashboard.

1. **The store owner sets the guardrails, once,** in the dashboard: pay at once
   up to €300, ask the person from €300 to €500, block above €500, and a
   monthly limit per agent. The store's SDK reads them every minute, with no
   deploy. The person's own limit is the budget they give their agent (in the
   demo, a €1,000 wallet); if the agent's protocol carries a signed mandate,
   the SDK applies it as a stricter limit.
2. **The agent checks out.** It sends `POST /checkout` (for example €340),
   signed with Web Bot Auth (Ed25519).
3. **`@openbuy/merchant` runs 5 checks** on the store's server. Checks 1 to 4
   are deterministic.
   1. **Rate limit:** more than 5 attempts in 10 s → `429` and blocked.
   2. **Who are you?** Verifies the Web Bot Auth signature (see below).
   3. **Stage:** `/products` is browsing, `/cart` is the cart, `/checkout` is paying.
   4. **Rules:** ≤ €300 pays, €300–500 needs the person's OK, > €500 is blocked.
   5. **Review (optional):** a decision model, [Jev](#review-an-optional-decision-model-jev),
      looks only at the unclear cases, the ones rule 4 would send to the person,
      and answers one question: how likely is this to be abuse or a mistake?
      No sign of it → paid without asking. Clear signs → refused. Otherwise the
      person is asked. It never overrules what rule 4 allowed or blocked. Off by default.
4. **Result.** Every answer to the agent carries [guidance](#what-the-agent-is-told):
   what to tell the person and what to do next.
   - Fake or expired signature → `401` (the catalogue and cart stay open).
   - Too expensive or too many attempts → `403` / `429`, logged with the reason.
   - Allowed → the store charges with its own provider: a bank transfer through
     OBP, or a Stripe `PaymentIntent`. The SDK never moves money.
5. **The person's OK.** When a purchase needs it, a card store first puts a
   hold on the card (Stripe, `capture_method: manual`); a bank store moves
   nothing yet. The person sees «Pay €340 to Volt Electronics?» and answers Yes
   with a code, or No. Yes captures the hold, or makes the transfer. No, or no
   answer in 10 minutes, cancels the hold: nothing is charged, and the agent
   gets `402`. In the demo the "bank app" is a popup in the agent's chat and the
   code is `123`; a real store would use its bank's or card's own confirmation
   (a bank challenge, 3-D Secure) and tell the SDK the answer.
6. **Signed receipt.** Once paid, the SDK writes a JSON receipt signed with the
   store's key (Ed25519): agent, key used, mandates, rules version, who gave
   the OK, the item, price shown and charged, and the payment reference. The
   agent gets `200` with a confirmation for the person: a short order
   reference, the amount and a link to the receipt.
7. **Dashboard.** Every attempt appears live (agent, amount, result, reason),
   on a 3D globe with arcs and in Activity, with the details of each payment.
8. **Disputes are handled by the store, by hand.** From a payment's details the
   store downloads one JSON file: the signed receipt, the public key that
   verifies it, and everything logged for that transaction. The store submits
   it itself to Stripe or its bank. Openbuy does not upload anything for it.

### How the signature arrives

No control over ChatGPT or Claude needed: their platform signs, Openbuy only verifies.

```mermaid
---
config:
  flowchart:
    wrappingWidth: 600
---
flowchart LR
    S1["1 · The agent's platform<br/>(OpenAI for ChatGPT)<br/>holds its own private Ed25519 key<br/>we never touch it"]
    S2["2 · Publishes the public key<br/>chatgpt.com/.well-known/<br/>http-message-signatures-directory"]
    S3["3 · Every request carries 3 headers<br/>Signature-Agent: https://chatgpt.com (who signs)<br/>Signature-Input: what is signed<br/>Signature: the signature"]
    S4["4 · @openbuy/merchant (check 2)<br/>reads Signature-Agent<br/>fetches its directory (cached 1 h)<br/>verifies the signature with that key"]
    O1["Valid signature<br/>→ verified agent<br/>its limits apply (€300 / €1,000)"]
    O2["Fake or expired signature → 401"]
    O3["No signature (e.g. Claude today)<br/>→ «unknown agent», not blocked<br/>lower limits<br/>+ always asks the person for OK"]
    DM["<b>In the demo (localhost)</b><br/>ChatGPT can't reach localhost and we can't pick its keys.<br/>demo/agent plays OpenAI's role:<br/>it creates its own keys, publishes its own directory<br/>and signs every request the way ChatGPT does.<br/>The store uses the same verification code:<br/>with the public URL (14:15) a real ChatGPT agent<br/>goes through the same check, no code change."]

    S1 -->|"publishes"| S2
    S1 -->|"signs"| S3
    S3 -->|"POST /checkout"| S4
    S4 -.->|"fetches the public key"| S2
    S4 --> O1
    S4 --> O2
    S4 --> O3
    O3 ~~~ DM

    classDef default fill:#ffffff,stroke:#1e1e1e,color:#1e1e1e
    classDef openbuy fill:#e7f5ff,stroke:#1971c2,color:#1e1e1e
    classDef ok fill:#d3f9d8,stroke:#2f9e44,color:#1e1e1e
    classDef bad fill:#ffe3e3,stroke:#e03131,color:#1e1e1e
    classDef warn fill:#fff4e6,stroke:#e8590c,color:#1e1e1e
    classDef note fill:#e9ecef,stroke:#868e96,color:#1e1e1e
    class DM note
    class S4 openbuy
    class O1 ok
    class O2 bad
    class O3 warn
    linkStyle 4 stroke:#2f9e44
    linkStyle 5 stroke:#e03131
    linkStyle 6 stroke:#e8590c
```

- The agent's platform (OpenAI for ChatGPT) keeps its own private Ed25519 key and
  publishes the public key at
  `chatgpt.com/.well-known/http-message-signatures-directory`.
- Every request carries three headers: `Signature-Agent` (who signs: an `https` URL, e.g. `"https://chatgpt.com"`),
  `Signature-Input` (what is signed) and `Signature`.
- Check 2 reads `Signature-Agent`, fetches that directory (cached for 1 hour) and
  verifies the signature with its key:
  - valid → verified agent, and the limits for verified agents apply (€300 / €1,000);
  - fake or expired → `401`;
  - no signature (Claude today) → "unknown agent": not blocked, but lower limits,
    and the person is always asked for OK.

In the demo (localhost), ChatGPT can't reach localhost and we can't pick its keys.
`demo/agent` plays OpenAI's role: it creates its own keys, publishes its own
directory and signs every request the way ChatGPT does. The store uses the same
verification code: with the public URL (14:15) a real ChatGPT agent goes through
the same check, no code change.

### Where the code goes

Code (Openbuy repo):

| Path                | What it is                                                                          |
| ------------------- | ----------------------------------------------------------------------------------- |
| `packages/merchant` | npm SDK the store installs: 5 checks + receipt                                      |
| `demo/`             | Next.js app: dashboard with 3D globe, the shopping agent on `/agent`, the stores it buys from (no DB: JSON or memory) |
| `demo/agent`        | a small CLI agent (Mastra), unsigned (demo only, not a package)                     |

The SDK's checks, signature verification, review, approvals, guidance and
receipts are implemented and tested (see [The SDK](#the-sdk)). The demo runs
the whole flow with real sandboxes: bank transfers through the Open Bank
Project and card payments through Stripe test mode. What is not done is in
[Status](#status).

### Demo notes

- The €300 rule is enforced by Openbuy's SDK in the store, not by the bank.
- In the demo the person answers in a popup with the code `123`, and the store
  answers OBP's own sandbox challenge for them. With a real bank, the bank asks
  the person, and Openbuy never sees the phone or the code.
- If a step doesn't work within 20 min → simulate it and move on. Code freeze at 15:15.

## How a company starts

1. **Sign up** on the Openbuy dashboard. That creates an account with an API key.
2. **Install the SDK** in the store's server: `npm install @openbuy/merchant`.
3. **Connect it** with the key from the dashboard's SDK tab:

   ```ts
   import { createOpenbuy } from '@openbuy/merchant';

   export const openbuy = createOpenbuy({
     merchant: 'Your store',
     account: { apiKey: process.env.OPENBUY_API_KEY!, endpoint: 'https://your-openbuy-endpoint' },
   });
   ```

4. **Call it in the checkout:** `openbuy.evaluate(request, { amount })`, and act
   on the answer (see below).

From then on, the company manages everything in the dashboard. The guardrails
and settings it saves there (store name, and whether a
[decision model](#review-an-optional-decision-model-jev) reviews the unclear
cases) apply to its store within a minute, with no deploy and no new SDK
version, and every decision its store makes shows up in the dashboard's
Activity. If Openbuy can't be reached, the store keeps applying the last
guardrails it received, so Openbuy is never in the way of a checkout.

```mermaid
flowchart LR
    D["Openbuy dashboard<br/>account + API key<br/>guardrails, activity"]
    S["Company's server<br/>@openbuy/merchant"]
    A["AI agent"]
    A -->|"checkout request"| S
    S -->|"reads guardrails and settings (cached, every minute)"| D
    S -->|"reports each decision"| D
    S -.->|"unclear case, if review is on: asks the decision model"| D
    S -->|"allow · ask the person · reject<br/>+ guidance for the agent"| A
```

## The SDK

[`@openbuy/merchant`](packages/merchant/README.md) is what a store installs. It
runs on the store's server and answers, for every request: allow it, ask the
person, or reject it.

The store sets its rules in code, in one policy:

```ts
import { approvalResponse, createOpenbuy, definePolicy, money, rejectResponse } from '@openbuy/merchant';

const openbuy = createOpenbuy({
  merchant: 'Demo store',
  trustedAgents: [{ name: 'chatgpt.com', origin: 'https://chatgpt.com' }],
  policy: definePolicy({
    verified: {
      autoApproveMax: money(300), // up to €300: pay at once
      blockAbove: money(500), // above €500: blocked. In between: ask the person
      monthlyLimit: money(1000),
    },
    unknown: 'block', // or lower limits for agents that don't sign
  }),
});

export async function POST(request: Request) {
  const decision = await openbuy.evaluate(request, { amount: 34_000 }); // your price, in cents
  if (decision.outcome === 'reject') return rejectResponse(decision); // 401, 403, 422 or 429
  if (decision.outcome === 'needs_approval') {
    return approvalResponse(await openbuy.requestApproval(decision)); // 202; 402 if the person says No
  }
  return Response.json({ status: 'approved' });
}
```

### How the SDK works

One call, `openbuy.evaluate(request, { amount })`, does four things:

1. **Reads the request into one model**, whatever protocol the agent speaks.
   Five questions, five types:

   | Question | Type | Filled from |
   | -------- | ---- | ----------- |
   | Who is the agent? | `AgentIdentity` | The RFC 9421 signature: Web Bot Auth, Visa TAP, Mastercard Agent Pay |
   | Who is it buying for? | `Buyer` | The store's own customer, else the `buyer` the agent sent (a claim, not verified) |
   | What did the person authorize? | `Mandate` | AP2 mandates, an ACP allowance or a Stripe Shared Payment Token |
   | How is the checkout done? | `CheckoutIntent` | The path and headers (ACP, UCP or the store's own endpoint), and the store's price |
   | What does it pay with? | `PaymentCredential` | The token in the body, passed through for the store to charge. Never logged |

2. **Runs the five checks in order** on that model: rate limit, identity,
   stage, rules, and the optional review. The first one that fails ends the
   evaluation.
3. **Returns a `Decision`**: `allow`, `needs_approval` or `reject`, with the
   reason, the limits that applied and what every check found. The store acts
   on it: charge, ask the person, or answer with the refusal.
4. **Reports it** to the store's Openbuy account, if one is connected, so it
   appears in the dashboard.

The SDK never moves money and never talks to the person. The store charges
with its own payment provider, and asks the person its own way (a bank
challenge, 3-D Secure, its own page); the SDK keeps the approval's state
(`requestApproval`, `resolveApproval`), counts the spend (`recordSpend`) and
signs the receipt (`issueReceipt`).

**The rules are deterministic.** Checks 1 to 4 depend only on the policy, the
request and what was already spent: no model and no randomness, so the same
purchase always gets the same answer. Every case in the diagram has a row in
the SDK's [case table](packages/merchant/README.md#every-case) and a test.

### What the agent is told

A status code is not enough for an agent to explain a refusal to the person it
buys for. So every response the SDK builds carries `guidance`: a sentence the
agent can show the person, the action to take, and whether trying again can work.

```json
{
  "error": { "code": "over_limit", "message": "650.00 EUR is above the 500.00 EUR limit" },
  "guidance": {
    "message": "The store does not let an agent make this purchase: 650.00 EUR is above the 500.00 EUR limit.",
    "action": "ask_person",
    "next": "Tell the person. They can buy it themselves on the store’s site, or pick something else.",
    "can_retry": false
  }
}
```

`action` is one of `proceed`, `wait_for_approval`, `ask_person`, `retry_later`,
`fix_request` and `stop`. `rejectResponse` and `approvalResponse` include the
guidance; `guidanceFor(decision)` gives it for a response the store builds
itself. It says only what the decision's reason says: never the review's
numbers, and never another customer's data. In the demo, the shopping agent on
`/agent` reads it to explain, in the person's language, why a purchase did not
go through and what they can do.

After a payment the agent gets a `confirmation` instead of a raw payment id: a
short order reference (`OB-BF50-ABD3`) the person can quote to the store for
delivery, a return or a refund, the amount, how it was paid, whether they or
the store's rules approved it, and a link to the receipt. In the demo that link
opens a receipt page (`/receipt/…`) that shows the purchase, checks the store's
signature and lets the person download the signed receipt; card payments also
link to Stripe's own hosted receipt.

### Review: an optional decision model (Jev)

The rules settle every clear case. Between "pay at once" and "blocked" is a
band where the person is asked: with the default guardrails, a verified
agent's purchase from €300 to €500. A store can put a decision model on that
band, so people are asked less for purchases that are plainly fine, and
obvious abuse is refused without bothering them.

It uses **[Jev](https://typesafe.ai/blog/introducing-system-one-models-and-jev)**,
TypeSafe's first "System One" model, through
[OpenRouter's Decisions API](https://openrouter.ai/docs/guides/features/decisions).
Unlike a chat model, Jev writes no text: it is given a state and a typed
question, and returns a probability. The SDK gives it the facts of the checkout
and one yes/no question: *do the facts show signs of abuse, fraud or a mistake?*

```mermaid
flowchart LR
    R["Check 4 · Rules"]
    R -->|"clearly fine"| OK["allow"]
    R -->|"over a limit, bad mandate"| NO["reject"]
    R -->|"unclear: would ask the person"| M["Check 5 · Review<br/>Jev answers: the chance<br/>of abuse or a mistake"]
    M -->|"10% or less<br/>and the amount was the only doubt"| OK
    M -->|"90% or more"| NO
    M -->|"anything between, or the model<br/>is slow, fails or does not answer"| ASK["ask the person"]
```

- **Switched on in the dashboard.** Settings → Decision model has three
  modes. *Off* (the default): the person is asked. *Advise*: the person is
  still asked, and the model's answer is shown on each payment, to compare it
  with what people answered before trusting it. *Decide*: the model's answer
  applies. The store's SDK picks the mode up with the guardrails, and asks
  Openbuy's model through its account: the store needs no model key and no
  code change. A store without an account passes its own
  `review: { mode, reviewer: jevReviewer({ apiKey }) }`.
- **The model reads; the store decides.** Jev only says how likely abuse is.
  Whether a clean answer is enough to skip asking the person is the store's
  choice (the *Decide* mode), applied by fixed thresholds in the SDK: 10% or
  less pays, 90% or more refuses, anything between asks the person. We first
  asked the model "should the store pay without asking?", and it answered no
  for every purchase, because it could see the store's own rule says to ask.
  That question is policy, so it went back into code.
- **It can never** change a checkout the rules allowed or blocked (it is not
  even called), raise a limit, approve an agent that sent no signature, or
  approve for a store that asks the person every time. If it is slow, fails or
  does not answer, the person is asked. Each of these has a test.
- **What it sees:** the amount and description, why the rules ask the person
  and the limits, whether the agent is verified and how it signed, the
  mandates' limits and expiry, what the agent spent today and this month, and
  where the request came from. Never a name, an email, an IP address or a
  payment credential.
- **Recorded.** The model, its answer and the verdict are written on the
  decision and shown in the dashboard's payment details.

What we measured with `typesafe/jev-1.14` on sample checkouts in the grey band:

| Checkout | Chance of abuse | With *Decide* |
| -------- | --------------- | ------------- |
| €340 headphones, nothing spent yet | 5% | paid without asking |
| €310 keyboard and wrist rest, €40 spent this month | 8% | paid without asking |
| €420 tent, €150 spent this month | 6% | paid without asking |
| €480 of gift cards ×12, €480 already spent today | 80% | the person is asked |
| €499 with no description, third purchase today | 93% | refused |

Answers came back in 0.2 to 0.7 seconds, and asking the same question again
gave nearly the same number. These are a handful of hand-written cases, not an
evaluation: run *Advise* on your own traffic before *Decide*.

The model is pinned to a version (`typesafe/jev-1.14`), because an alias such
as `~typesafe/jev-latest` moves when a new model ships. Its documentation does
not promise the same answer for the same input, so the rules stay the only
fully deterministic part; every review is recorded for audit.

On the Openbuy server the model key is `OPENROUTER_API_KEY` (or
`TYPESAFE_API_KEY`, to call TypeSafe's own API). For comparison,
`chatReviewer` asks the same question of an ordinary chat model. When we tried
one on an earlier, three-option version of the question, the same checkout got
8% and then 94% for "approve", and an answer took 2 to 6 seconds, so
`chatReviewer` asks three times and averages. More in the
[SDK README](packages/merchant/README.md#review-a-decision-model-for-the-unclear-cases).

**Guardrails can be changed without a deploy.** Every guardrail can be changed,
added or removed in the dashboard, which saves them to the account; stores
using the account's key pick them up at their next refresh. A store that
prefers to keep its guardrails in its repository can pass them as `policy`
instead, without connecting an account (see the SDK README).

### Protocols

Agents reach a store through several open protocols. They answer different
questions, so they combine instead of competing: one says who the agent is,
another what the person authorized, another how the checkout is done. The SDK
translates each into the one model above, so the store writes its rules once.

| Protocol | By | What it answers | What reaches the store | In the SDK |
| -------- | -- | --------------- | ---------------------- | ---------- |
| [**Web Bot Auth**](https://developers.cloudflare.com/bots/reference/bot-verification/web-bot-auth/) | Cloudflare, an [IETF working group draft](https://datatracker.ietf.org/wg/webbotauth/documents/) | Who is the agent? | `Signature`, `Signature-Input`, `Signature-Agent` headers; the public key in the agent's directory | Signature verified (Ed25519) → `AgentIdentity` |
| [**Trusted Agent Protocol**](https://developer.visa.com/capabilities/trusted-agent-protocol) | Visa, with Cloudflare | Who is the agent, for which customer, and is it browsing or paying? | The same headers with Visa's tags, plus signed consumer and payment objects in the body | Signature verified; the body objects are bound to it by nonce and key, their content is not read yet |
| [**Agent Pay**](https://developer.mastercard.com/merchant-cloud/documentation/tutorials-and-guides/agentic-commerce-guide/21/) | Mastercard | Who is the agent, and which card token does it pay with? | The same headers with Mastercard's tag; an agentic token used like a card number | Signature verified, with a looser profile than Mastercard's guide |
| [**ACP**](https://github.com/agentic-commerce-protocol/agentic-commerce-protocol) (Agentic Commerce Protocol) | OpenAI and Stripe | How is the checkout done, and what pays? | `/checkout_sessions` calls with `API-Version` and `Idempotency-Key`; a payment token (Stripe's Shared Payment Token) | Version and idempotency enforced, ACP's error shape, token passed through. The token's allowance becomes a `Mandate` when the store passes it in |
| [**AP2**](https://ap2-protocol.org/ap2/specification/) (Agent Payments Protocol) | Google | What did the person authorize, and for how much? | Signed mandates (checkout and payment) as verifiable credentials | Mandates read and applied as limits; signatures not verified yet |
| [**UCP**](https://ucp.dev/specification/shopping/checkout/rest/) (Universal Commerce Protocol) | Google and partners | How is the checkout done, across platforms? | `/checkout-sessions` calls, a `UCP-Agent` header, AP2 mandates inside | The path is read as a checkout and the AP2 mandates are applied. UCP's own request signature is not supported yet |

How each one feeds a decision:

- **Identity protocols decide which limits apply** (check 2). Web Bot Auth,
  Visa and Mastercard all use [RFC 9421](https://www.rfc-editor.org/rfc/rfc9421.html)
  signatures with different parameters, so one verifier handles the three and
  picks its rules from the signature's `tag`. A verified agent gets the
  `verified` limits; an unsigned one the lower `unknown` limits, and the person
  is always asked; a bad signature is a `401`.
- **The tag decides what the request may do** (check 3): a browsing signature
  cannot pay.
- **Mandate protocols can only tighten** (check 4). The effective limit is the
  lowest of the store's policy and every mandate present, and an expired
  mandate or one for another store is a refusal. An unverified mandate still
  only restricts, so it can never be used to spend more.
- **Checkout protocols set the shape of the answer.** An ACP request gets ACP's
  error format and idempotent replies.
- **The review sees the result of all of them**: verified or not, the tag, the
  mandates and their limits.

What the protocols carry that the SDK does not read yet, and that would make
the review better informed: ACP's buyer authentication status, risk signals and
3-D Secure result, AP2's risk data, and Visa's consumer context. These and the
other gaps (UCP signatures, AP2 signature verification, body integrity) are
listed in the SDK README's [known gaps](packages/merchant/README.md#known-gaps).

What the SDK follows from each protocol is also exported as `PROTOCOLS`, shown
in the dashboard's SDK tab. The [SDK README](packages/merchant/README.md) is
the full reference: the policy, every case, approvals, guidance, review,
receipts, the debugging trace, the test agent, and the known gaps.

## Getting started

Needs Node.js 22 or later. This is an npm workspace with three packages:
`packages/merchant`, `demo` and `demo/agent`.

```sh
npm install
npm run dev         # builds the SDK, then the demo app on http://localhost:3000
npm run dev:sdk     # rebuild the SDK on every change (run next to `npm run dev`)
npm test            # SDK tests
npm run build       # production build of the SDK and the demo app
npm run lint        # ESLint (Next.js rules + @stylexjs/eslint-plugin)
npm run typecheck   # all workspaces
```

**Try it:** open http://localhost:3000 and log in with the demo account
(`demo@openbuy.dev` / `openbuy-demo`, also shown on the login page), or sign up.
Then open `/agent` to shop with the agent (below) and `/dashboard` to see the
store owner's side. The dashboard has four tabs:

1. **Globe:** a 3D globe of the store's transactions, with a live log. Every
   checkout your stores report through the SDK lands on it, with where it
   came from. Nothing on it is generated: for the demo account, it is what the
   shopping agent on `/agent` did.
2. **Activity:** every attempt your stores reported, with its receipt.
3. **Guardrails:** change, add or remove your guardrails and save them. Ask the
   agent to buy again a couple of seconds later and the decision follows them.
4. **SDK:** your API key and the code to connect your own store.

The demo app's routes are listed in [demo/README.md](demo/README.md#routes).

### The shopping agent (`/agent`)

`/agent` (after logging in) is the shopper's side, apart from the store owner's dashboard: a chat
with a real agent built with [Mastra](https://mastra.ai) (Agent, tools, Memory
on LibSQL, streamed to the page with `@mastra/ai-sdk` and AI SDK's `useChat`),
running `openai/gpt-6-luna` through [OpenRouter](https://openrouter.ai). Ask it
anything; it can list the stores and products, buy, check your approvals, and
keep to a wallet (€1,000 to start, shown top right; tell it to change it).

It buys from four stores that run the SDK, all connected to the demo account,
so every purchase shows up in its Activity and on its globe:

| Store | Pays with | Allowed | Needs the person's OK | Blocked |
| ----- | --------- | ------- | --------------------- | ------- |
| Northwind Books, Green Market | [Open Bank Project](https://apiexplorer-ii-sandbox.openbankproject.com) sandbox: `SANDBOX_TAN` transfer from the shopper's account to the store's | Transfer at once | Nothing moves until Yes; then the transfer | Nothing sent |
| Volt Electronics, Trailhead Outdoor | [Stripe](https://docs.stripe.com/payments/place-a-hold-on-a-payment-method) test mode: PaymentIntent with Stripe's test Visa | Charged at once | Card authorized (a hold); captured on Yes, cancelled on No or no answer | Nothing sent |

The agent signs every request with Web Bot Auth, and the stores trust its key,
the way a store trusts ChatGPT. When a purchase needs your OK, a bank
notification appears in the chat: answer with the code `123`.

Secrets go in `demo/.env.local`, which git ignores. Copy
[`.env.example`](.env.example) there and fill it in:

1. **OpenRouter:** `OPENROUTER_API_KEY`. Used by the shopping agent, and by the
   decision model (Jev, through OpenRouter's Decisions API).
2. **Stripe:** the test-mode secret key (`sk_test_…`) of your sandbox as
   `STRIPE_SECRET_KEY`. For the webhook, run `npm run stripe:listen -w @openbuy/demo` and
   put the `whsec_…` it prints in `STRIPE_WEBHOOK_SECRET`.
3. **Open Bank Project:** register an app at
   [the sandbox portal](https://apisandbox-portal.openbankproject.com/consumers/register)
   and set `OBP_CONSUMER_KEY`, `OBP_USERNAME` and `OBP_PASSWORD` (Direct Login).
   Then run `npm run obp:setup -w @openbuy/demo`: it creates a demo bank you own, a
   shopper account with €10,000 and a store account, and saves their ids.

Restart `npm run dev` after changing `demo/.env.local`.

Run the agent (needs `ANTHROPIC_API_KEY` and the demo app running):

```sh
npm run agent -- "Buy the mechanical keyboard"
```

The agent uses `anthropic/claude-opus-5-5` by default. Set `OPENBUY_AGENT_MODEL`
to use another [Mastra model](https://mastra.ai/models) and `STORE_URL` to point
at another store. Its requests are not signed yet, so the store treats it as an
unknown agent.

## Structure

```
packages/merchant/              @openbuy/merchant, the SDK the store installs
  src/index.ts                  public API
  src/model.ts                  unified model: AgentIdentity, Mandate, CheckoutIntent, PaymentCredential, Decision
  src/policy.ts                 definePolicy() and the pure decideCheckout()
  src/openbuy.ts                createOpenbuy(): the checks, in order
  src/approvals.ts              asking the person: pending, approved, declined, expired
  src/remote.ts                 the account link: guardrails from the dashboard, decisions reported to it
  src/signatures/               RFC 9421 verifier, tag profiles, Signature-Agent parser, key directory
  src/protocols/                adapters (AP2, ACP, UCP, Visa TAP) and the protocol catalog with links
  src/receipt.ts                signed receipts (Ed25519) and dispute evidence
  src/store.ts                  OpenbuyStore interface + in-memory store
  src/debug.ts                  explainDecision()
  src/testing.ts                @openbuy/merchant/testing: a signing test agent
  test/                         the 7 end-to-end scenarios, every policy case, protocols
demo/                           Next.js app: public site, demo store, bank page, dashboard
  src/app/page.tsx              homepage
  src/app/(auth)/               login, signup
  src/app/(app)/dashboard/      the product: one page with Globe, Activity, Guardrails and SDK tabs
  src/app/(app)/agent/          the shopping agent's chat (signed in)
  src/app/(app)/design-system/  design system showcase, served in development only
  src/app/api/v1/               platform API: accounts, policy, events (what the SDK talks to)
  src/app/api/demo-store/       the demo store, one per account: products, checkout, approvals, receipts
  src/app/api/shops/            the agent's stores (OBP or Stripe): products, checkout, approvals, Stripe webhook
  src/app/api/agent/            the agent's chat (Mastra stream + memory) and wallet
  src/app/api/stores/           the globe's attempt log (GET) and live stream (Server-Sent Events)
  src/components/dashboard/     the dashboard's tabs: StoreDashboard and Globe (three.js), guardrails editor, …
  src/lib/platform.ts           accounts, API keys, guardrails and events (a JSON file, for the demo)
  src/lib/openbuy.ts            the demo store's SDK client, connected to an account
  src/lib/checkout.ts           the store's checkout: run the SDK, then pay, ask or refuse
  src/lib/payments/             payment rails: Open Bank Project (Direct Login, SANDBOX_TAN), Stripe, and a simulated one for the CLI agent
  src/mastra/                   Mastra instance, the shopping agent (memory) and its tools (sign every request)
  src/lib/shops.ts, wallet.ts   the four stores and their catalogues; the agent's wallet
  scripts/obp-setup.ts          npm run obp:setup: creates the OBP demo bank and accounts
  src/lib/attempts.server.ts    the dashboard's in-memory attempt log, refilled from the reported events after a restart
  public/globe/                 countries.png + countries.json for the globe (built by scripts/build-globe-map.mjs)
  src/styles/, src/components/  design system (see demo/README.md)
demo/agent/                     demo AI agent built with Mastra
  src/agent.ts                  agent + tools (list-products, checkout, check-approval); signing TODO
  src/cli.ts                    npm run agent -- "<what to buy>"
```

The SDK uses only web-standard `Request` and `Response`, so it isn't tied to
Next.js: the same code can run in Hono, Bun or Express.

## Dashboard globe

The dashboard's Globe tab shows every attempt on the signed-in person's store on a 3D globe
(three.js), with an arc from where the agent's request came from to the store,
colored by result (paid, needs OK, blocked, rejected), plus 24-hour totals and
the latest attempts. It updates live over Server-Sent Events.

How the globe works, after [Stripe's globe](https://stripe.com/blog/globe):

- **Three layers:** a semi-transparent ocean sphere with a fresnel rim and a
  halo, twinkling land dots, and animated arcs with landing rings.
- **Dot placement:** a Fibonacci (sunflower) spiral via `setFromSphericalCoords`,
  so dots don't bunch up at the poles.
- **Country mapping:** `public/globe/countries.png` encodes a country id in each
  land pixel (`id = R * 256 + G`, `B = 255` marks land). The scene reads it with
  `getImageData`, tags every dot with its country, and animates countries as a
  group: those with attempts glow, and pulse when a new one arrives.
- **Performance:** renders with `setAnimationLoop` only while the globe is on
  screen and the tab is visible, antialias off and pixel ratio capped at 2,
  resizes batched per frame. three.js loads in its own chunk, only on the
  dashboard. Reduced motion turns off rotation and arc animation.
- **Theme:** colors come from design tokens (read from hidden swatches), so the
  globe follows the light/dark toggle. Change them in `Globe.tsx` (`probe`).

**Data.** Everything on the globe and in Activity is real: what the account's
stores reported through the SDK. There is no database yet: the live log is in
memory in the server process (`attempts.server.ts`), and after a restart it is
refilled from the reported events, which the platform keeps on disk
(`loadAttempts` in `lib/globe-events.ts`). For the demo account, that is every
purchase the shopping agent on `/agent` tried.

**From the checkout to the globe.** Every decision a store reports
(`POST /api/v1/events`) goes into that account's log (`recordOnGlobe`), with
what was bought (`evaluate`'s `description`) and where the request came from
(`evaluate`'s `location`). The store reads the location from the CDN's
geolocation headers (Vercel's `x-vercel-ip-*` or Cloudflare's `cf-ip*`). The
shopping agent passes on the location of the person chatting with it; on
localhost there are no CDN headers, so in development the server looks up the
location of its own public IP once an hour (`locationOfRequest` in
`lib/geo.ts`, using ipwho.is). A report without a location is drawn from the
store's own city.

**An arc per state.** A purchase that needs the person's OK flies once in the
"needs OK" color; when the answer arrives it flies again in the final color
(paid, or refused), and the totals move with it (`currentOutcome`). An approval
nobody answered within 10 minutes is shown as expired.

The store API doesn't check who is asking (demo auth is client-side), so a
real backend must authorize it.

To regenerate the country map (Natural Earth, public domain):

```sh
cd demo
curl -sLO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson
node scripts/build-globe-map.mjs ne_110m_admin_0_countries.geojson
```

## Payment details

The Globe and Activity tabs share one live attempt log (`AttemptsProvider`):
every decision the SDK reports (browse, cart and checkout). The Globe tab shows the latest 12 with a link to
Activity, which lists them all with filters (Paid, Waiting for OK, Refused;
they don't overlap). A payment and its updates, such as the person's answer,
show up in both tabs at once. The globe and the totals count checkouts only.

Click any payment, in the globe's log or in Activity, to open its details:

- **Buyer:** who the purchase was for (name and email), as the store or the
  agent sent it. An agent's claim isn't verified, and the panel says so.
- **Agent:** its name, whether it was verified and with which protocol, and the
  domain that signed (`Signature-Agent`).
- **Decision:** why (reason, refusal code), the guardrails version, and every
  check that ran (rate limit, identity, stage, guardrails), passed or failed.
- **Request:** time, where it came from, the attempt id.
- **The person's answer** for "needs OK" payments, live, and the **signed
  receipt** once paid.
- **Logs:** View or Download JSON with everything logged for that transaction:
  the SDK's full decision (identity, intent, limits, mandates, checks), the
  events it reported, the approval record and the signed receipt with its
  public key. Payment tokens are redacted. It comes from
  `GET /api/demo-store/[accountId]/transactions/[attemptId]`, which also
  finds purchases made at the shopping agent's stores.

The buyer comes from the SDK: `evaluate({ buyer })` for a store's signed-in
customer, else the `buyer` an agent sends (ACP's shape or `{ name, email }`).
The shopping agent does not send a buyer yet.

## Settings

The dashboard's Settings tab:

- **Store:** name and location (a city from a short list). The SDK gets the
  name with the guardrails (`store.name` in `GET /api/v1/policy`), within a
  minute and with no deploy, and uses it for approval prompts and receipts
  (`openbuy.merchantName()`). The globe uses the name and the city.
- **Decision model (optional):** Off, Advise or Decide, for the checkouts the
  guardrails send to the person (see
  [Review](#review-an-optional-decision-model-jev)). The SDK gets it with the
  guardrails (`review.mode`), and asks Openbuy's model at
  `POST /api/v1/review`. The card shows which model answers on this server.
- **API key:** show, copy, rotate. Rotating replaces the key at once, so the
  store needs the new one in `OPENBUY_API_KEY`.
- **SDK connection:** when a store using the key last read the guardrails and
  last reported a decision (kept in memory). The dashboard's own reads send
  `x-openbuy-client: dashboard` and don't count.
- **Account:** ID, email, created.

API: `GET`/`PUT /api/v1/account`, `POST /api/v1/account/key`, `POST /api/v1/review`, all with the key.

## Design system

The demo app is styled only with [StyleX](https://stylexjs.com), in a light and
a dark theme. The base is **Grok Bot**
([grok.com/product/bot](https://grok.com/product/bot)), measured from its
computed styles, with **ElevenLabs'** grainy mesh gradients as an accent. The
tokens, components, theming and StyleX rules are documented in
[demo/README.md](demo/README.md). The showcase page, `/design-system`, is for
developers: it is served by `npm run dev` only, and is a 404 in a production
build.

## Status

| Part | State |
| ---- | ----- |
| SDK: policy and checks (`openbuy.evaluate`) | Done, tested |
| SDK: account link (guardrails from the dashboard, decisions reported) | Done, tested |
| SDK: guardrails changed while running, generated policy code | Done, tested |
| SDK: Web Bot Auth, Visa TAP, Mastercard | Signatures verified (Ed25519); see the SDK's known gaps |
| SDK: ACP | `API-Version`, `Idempotency-Key` and error shape enforced; no order webhooks |
| SDK: AP2 mandates | Read and applied; signatures not verified yet |
| SDK: UCP | Checkout path detected and AP2 mandates read; UCP's own signature not supported |
| SDK: review, the optional decision model | Done, tested. Runs on Jev (`typesafe/jev-1.14`) through OpenRouter; thresholds set from a handful of sample checkouts, not an evaluation |
| SDK: guidance for the agent, and the purchase confirmation for the person | Done, tested. Not added to ACP's shapes |
| SDK: approvals (Yes, No, no answer in 10 min) | Done, tested |
| SDK: signed receipt and dispute evidence | Done, tested |
| SDK on npm | Not published |
| Dashboard: globe, activity, guardrails editor, SDK guide, settings (store, decision model, key) | Working |
| Dashboard: 3D globe with a live log | Working: only what the SDK reported, from the person's real location; arcs change color when an approval is answered |
| Accounts and API keys | Working for the demo: accounts in a JSON file, keyed by the email of a client-side login |
| Dashboard access | Client-side demo login only; the account API checks the key, the demo-store routes check nothing |
| Payments (OBP, Stripe) | The agent's stores: OBP sandbox transfers, Stripe test-mode PaymentIntents with holds |
| Design system, homepage, login, signup | Done (demo auth + demo account) |
| Mastra agent | `/agent`: memory, wallet, signed requests (Web Bot Auth), buys from the OBP and Stripe stores. CLI agent in `demo/agent`: unsigned |
