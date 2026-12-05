# Openbuy

![Openbuy dashboard: every purchase AI agents attempt in your store, live on a globe](docs/assets/dashboard.jpg)

**Let AI agents buy in your store, within limits you set, with proof of every purchase.**
Install one SDK on your checkout. It checks **which agent is buying**, decides **pay, ask the
person, or block** from the guardrails you set in a dashboard, and signs **a receipt for every
payment** that you can hand to your bank or Stripe if a charge is ever disputed.

**One SDK for every agent protocol.** Web Bot Auth, Visa's Trusted Agent Protocol, Mastercard
Agent Pay, ACP, AP2 and UCP each answer one part of the question. Openbuy reads all of them into
one decision, so you write your rules once.

**Your money never goes through us.** You charge with your own provider (your bank, Stripe), and
the person approves with their own bank. Openbuy only decides, explains and keeps the proof.

## Why it exists

AI agents are starting to check out on people's behalf, and a store has no good answer yet to
three questions:

- **Is this a real agent, or a scraper pretending to be one?** Agent platforms now sign their
  requests, but each in its own protocol.
- **How much should it be allowed to spend without asking?** €28 of coffee is fine. €480 of gift
  cards bought in a burst is not. Today it is all or nothing.
- **What do you show the bank when the person says "I never bought that"?** A log line is not
  evidence. A receipt signed at the moment of purchase is.

Openbuy answers the three on your own server, in one call, before you charge.

## See it

**The person asks their agent to buy.** Over the store's limit for paying at once, the person's
bank asks them first. Nothing is charged until they say yes.

<p align="center">
  <img src="docs/assets/agent-approval.jpg" width="49%" alt="The shopping agent asks the person's bank to approve a €340 payment" />
  <img src="docs/assets/agent-paid.jpg" width="49%" alt="After the approval, the agent confirms the payment with an order reference and a receipt link" />
</p>

**The person gets a receipt they can use,** not a raw payment id: an order reference to quote to
the store, and a receipt signed by the store, checked on the page.

<p align="center">
  <img src="docs/assets/receipt.jpg" width="80%" alt="Receipt page: Volt Electronics, €340, order reference, signature valid" />
</p>

**The store sees why every decision was made,** and sets its guardrails without a deploy.

<p align="center">
  <img src="docs/assets/payment-details.jpg" width="50%" alt="Payment details: verified agent, the reason, and every check that ran" />
</p>
<p align="center">
  <img src="docs/assets/guardrails.jpg" width="90%" alt="Guardrails: pay at once up to €300, block above €500, monthly limit €1,000" />
</p>

**Optional: a decision model for the unclear cases.** Between "pay at once" and "blocked", a
model can say how likely a purchase is to be abuse, so people are asked less for purchases that
are plainly fine. It never overrules the guardrails.

<p align="center">
  <img src="docs/assets/decision-model.jpg" width="50%" alt="Settings: decision model Off, Advise or Decide, answered by Jev through OpenRouter" />
</p>

Every screenshot is the demo in this repo, with real sandbox payments: Stripe test mode and the
Open Bank Project sandbox.

## Quickstart

> `@openbuy/merchant` is not on npm yet. Until it is, build it from this repo
> (`npm run build:sdk`) and depend on `packages/merchant`.

```ts
import { approvalResponse, createOpenbuy, rejectResponse } from '@openbuy/merchant';

const openbuy = createOpenbuy({
  merchant: 'Your store',
  // Your guardrails come from the dashboard, refreshed every minute.
  account: { apiKey: process.env.OPENBUY_API_KEY!, endpoint: 'https://your-openbuy-endpoint' },
  trustedAgents: [{ name: 'chatgpt.com', origin: 'https://chatgpt.com' }],
});

export async function POST(request: Request) {
  const decision = await openbuy.evaluate(request, { amount: 34_000 }); // your price, in cents
  if (decision.outcome === 'reject') return rejectResponse(decision); // 401, 403, 422 or 429
  if (decision.outcome === 'needs_approval') {
    return approvalResponse(await openbuy.requestApproval(decision)); // 202 while the person decides
  }
  // allow: charge with your own provider, then sign the receipt (openbuy.issueReceipt)
  return Response.json({ status: 'approved' });
}
```

It uses only web-standard `Request` and `Response`, so it runs in Next.js, Hono, Bun or Express.
No account? Pass your guardrails in code with `policy: definePolicy({ … })`. The full reference is
the [SDK README](packages/merchant/README.md).

## Try the demo

Needs Node.js 22 or later.

```sh
npm install
cp .env.example demo/.env.local   # then fill it in (below)
npm run dev                       # http://localhost:3000
```

Log in with the demo account (`demo@openbuy.dev` / `openbuy-demo`, also on the login page). Then:

1. Open **`/agent`** and ask the agent to buy something. It has a €1,000 wallet and four stores:

   | Store | Pays with | Over €300 |
   | ----- | --------- | --------- |
   | Northwind Books, Green Market | [Open Bank Project](https://apiexplorer-ii-sandbox.openbankproject.com) sandbox transfer | Nothing moves until the person says yes |
   | Volt Electronics, Trailhead Outdoor | [Stripe](https://docs.stripe.com/payments/place-a-hold-on-a-payment-method) test mode | The card is held, then captured on yes or released on no |

   Try *"Buy coffee beans and a USB-C cable"* (paid at once), *"Buy the noise-cancelling
   headphones"* (€340: your bank asks you, the code is `123`) and *"Buy the mountain bike"*
   (€1,200, over the €500 limit: blocked, and the agent explains why).
2. Open **`/dashboard`** next to it. Every attempt lands on the globe and in Activity, from your
   real location, and changes color when you answer the bank.
3. Change a guardrail, ask the agent again, and watch the decision follow.

The keys go in `demo/.env.local`, which git ignores:

| Variable | For | Where to get it |
| -------- | --- | --------------- |
| `OPENROUTER_API_KEY` | The agent, and the decision model | [openrouter.ai](https://openrouter.ai/keys) |
| `STRIPE_SECRET_KEY` | The card stores | Your Stripe sandbox, test mode (`sk_test_…`) |
| `OBP_CONSUMER_KEY`, `OBP_USERNAME`, `OBP_PASSWORD` | The bank stores | [OBP sandbox portal](https://apisandbox-portal.openbankproject.com/consumers/register), then run `npm run obp:setup -w @openbuy/demo` once |

Other commands: `npm test` (SDK tests), `npm run typecheck`, `npm run lint`, `npm run build`.
The app's routes and internals are in [demo/README.md](demo/README.md).

---

## How it works

The colors show who does each step:
🟨 person · 🟪 AI agent · 🟦 store + Openbuy · 🟩 bank or Stripe · 🟧 dashboard.

```mermaid
---
config:
  flowchart:
    wrappingWidth: 600
---
flowchart TB
    G0["The store owner, once<br/>sets the guardrails in the dashboard<br/>≤ €300 pays · €300–500 asks · #gt; €500 blocks"]
    P0["The person asks their agent to buy<br/>and gives it a budget"]
    A1["AI agent<br/>sends the signed checkout request"]

    subgraph MW["@openbuy/merchant#nbsp;—#nbsp;5#nbsp;checks#nbsp;on#nbsp;the#nbsp;store's#nbsp;server"]
        direction LR
        C1["1 · Rate limit"]
        C2["2 · Who are you?<br/>signature"]
        C3["3 · Stage<br/>browse · cart · pay"]
        C4["4 · Rules<br/>pay · ask · block"]
        C5["5 · Review<br/>optional model"]
    end

    D{"Result?"}
    B1["The store charges<br/>with its own provider<br/>(bank transfer, Stripe)"]
    P1["The person's bank asks<br/>«Pay €340 to Volt Electronics?»"]
    X1["No, or no answer in 10 min<br/>nothing is charged"]
    R6["Signed receipt<br/>agent · key · rules version<br/>who approved · price · payment reference"]
    A2["To the agent: paid<br/>order reference + receipt link"]
    A401["To the agent: refused<br/>+ what to tell the person"]
    Q1["Dashboard, live<br/>every attempt and why"]
    Q2["If a charge is disputed<br/>the store downloads the evidence (JSON)<br/>and submits it to Stripe or its bank"]

    G0 -.->|"read every minute,<br/>no deploy"| MW
    P0 --> A1
    A1 -->|"POST /checkout €340"| MW
    C1 --> C2 --> C3 --> C4 --> C5
    MW --> D
    D -->|"allowed"| B1
    D -->|"needs OK"| P1
    D -->|"refused"| A401
    P1 -->|"Yes + code"| B1
    P1 -->|"No"| X1
    X1 --> A401
    B1 --> R6 --> A2
    D -->|"every decision"| Q1
    Q1 -->|"Download JSON"| Q2

    classDef person fill:#ffec99,stroke:#1e1e1e,color:#1e1e1e
    classDef agent fill:#d0bfff,stroke:#1e1e1e,color:#1e1e1e
    classDef store fill:#a5d8ff,stroke:#1e1e1e,color:#1e1e1e
    classDef bank fill:#b2f2bb,stroke:#1e1e1e,color:#1e1e1e
    classDef dash fill:#ffd8a8,stroke:#1e1e1e,color:#1e1e1e
    classDef decision fill:#fff3bf,stroke:#1e1e1e,color:#1e1e1e
    class P0,P1 person
    class A1,A2,A401 agent
    class C1,C2,C3,C4,C5,R6 store
    class B1,X1 bank
    class G0,Q1,Q2 dash
    class D decision
    style MW fill:#e7f5ff,stroke:#1971c2,stroke-dasharray:5 5,color:#1971c2
```

One call, `openbuy.evaluate(request, { amount })`, reads the request into one model whatever
protocol the agent speaks, runs five checks, and returns `allow`, `needs_approval` or `reject`
with the reason and what every check found:

| # | Check | What it does |
| - | ----- | ------------ |
| 1 | Rate limit | More than 5 attempts in 10 s: `429`, and the client is blocked for a minute |
| 2 | Who are you? | Verifies the agent's signature. Fake or expired: `401`. None: an "unknown agent", with lower limits, and the person is always asked |
| 3 | Stage | Browsing, cart or paying. A signature made for browsing cannot pay |
| 4 | Rules | Pay at once, ask the person, or block, from your guardrails and any mandate the person signed (a mandate can only make limits stricter) |
| 5 | Review | Optional. A decision model looks only at the purchases rule 4 would send to the person |

**Checks 1 to 4 are deterministic:** no model and no randomness, so the same purchase always gets
the same answer. Every case has a row in the SDK's [case table](packages/merchant/README.md#every-case)
and a test.

**The SDK never moves money and never talks to the person.** The store charges with its own
provider and asks the person its own way (a bank challenge, 3-D Secure). The SDK keeps the
approval's state, counts the spend and signs the receipt.

**Disputes are handled by the store, by hand.** From any payment in the dashboard the store
downloads one JSON file, with the signed receipt, the public key that verifies it, and everything
logged for that purchase, and submits it to Stripe or its bank itself.

### What the agent is told

A status code is not enough for an agent to explain a refusal. Every response the SDK builds
carries `guidance`: a sentence to show the person, what to do next, and whether retrying can work.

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

After a payment the agent gets a `confirmation` instead of a raw payment id: an order reference
(`OB-395B-92DB`) the person can quote for delivery, a return or a refund, the amount, how it was
paid, who approved it, and a link to the receipt.

### Review: an optional decision model

Between "pay at once" and "blocked" is a band where the person is asked: with the default
guardrails, €300 to €500. A store can put a decision model on that band. It uses
**[Jev](https://typesafe.ai/blog/introducing-system-one-models-and-jev)**, TypeSafe's
"System One" model, through [OpenRouter's Decisions API](https://openrouter.ai/docs/guides/features/decisions).
Jev writes no text: given the facts of the checkout, it returns the probability that they show
signs of abuse, fraud or a mistake.

```mermaid
flowchart LR
    R["Check 4 · Rules"]
    R -->|"clearly fine"| OK["pay"]
    R -->|"over a limit"| NO["refuse"]
    R -->|"unclear"| M["Check 5 · Review<br/>chance of abuse?"]
    M -->|"10% or less, and the<br/>amount was the only doubt"| OK
    M -->|"90% or more"| NO
    M -->|"anything between,<br/>or no answer in time"| ASK["ask the person"]
```

- **Three modes, in Settings.** *Off* (the default), *Advise* (the answer is shown on each payment,
  nothing changes) and *Decide*. The store needs no model key and no code change.
- **The model reads, the store decides.** Fixed thresholds in the SDK turn the probability into
  a verdict. The model can never change what the rules allowed or blocked (it is not even called),
  raise a limit, or approve an agent that sent no signature. If it is slow or fails, the person
  is asked.
- **It never sees** a name, an email, an IP address or a payment credential.

What `typesafe/jev-1.14` answered on hand-written checkouts in the grey band:

| Checkout | Chance of abuse | With *Decide* |
| -------- | --------------- | ------------- |
| €340 headphones, nothing spent yet | 5% | paid without asking |
| €420 tent, €150 spent this month | 6% | paid without asking |
| €480 of gift cards ×12, €480 already spent today | 80% | the person is asked |
| €499 with no description, third purchase today | 93% | refused |

A handful of cases, not an evaluation: run *Advise* on your own traffic before *Decide*. Details
in the [SDK README](packages/merchant/README.md#review-a-decision-model-for-the-unclear-cases).

### Protocols

The protocols answer different questions, so they combine instead of competing: one says who the
agent is, another what the person authorized, another how the checkout is done.

| Protocol | By | Answers | In the SDK |
| -------- | -- | ------- | ---------- |
| [Web Bot Auth](https://developers.cloudflare.com/bots/reference/bot-verification/web-bot-auth/) | Cloudflare, [IETF draft](https://datatracker.ietf.org/wg/webbotauth/documents/) | Who is the agent? | Signature verified, key from the agent's directory |
| [Trusted Agent Protocol](https://developer.visa.com/capabilities/trusted-agent-protocol) | Visa | Who is the agent, browsing or paying? | Signature verified; body objects bound to it by nonce and key |
| [Agent Pay](https://developer.mastercard.com/merchant-cloud/documentation/tutorials-and-guides/agentic-commerce-guide/21/) | Mastercard | Who is the agent, which card token? | Signature verified, with a looser profile than Mastercard's guide |
| [ACP](https://github.com/agentic-commerce-protocol/agentic-commerce-protocol) | OpenAI, Stripe | How is the checkout done, what pays? | Version and idempotency enforced, ACP's error shape, token passed through |
| [AP2](https://ap2-protocol.org/ap2/specification/) | Google | What did the person authorize? | Mandates applied as limits. Mandate chains from listed issuers are verified (signatures, delegation, binding hashes), checked against chains made by AP2's reference SDK |
| [UCP](https://ucp.dev/specification/signatures/) | Google and partners | How is the checkout done, across platforms? | Checkout path read, AP2 mandates applied, request signatures verified with the key from the agent's UCP profile |

Signatures can use Ed25519, ECDSA P-256 and P-384, or RSA keys. What the SDK does not cover yet
is in its [known gaps](packages/merchant/README.md#known-gaps).

## Status

| Part | State |
| ---- | ----- |
| SDK: the five checks, approvals, guidance, confirmation, signed receipts | Done, tested |
| SDK: guardrails from the dashboard, changed without a deploy | Done, tested |
| SDK: Web Bot Auth, Visa TAP, Mastercard (Ed25519) | Done, tested against our own signing agent |
| SDK: ECDSA and RSA keys, UCP signatures, AP2 chain verification | Implemented; their tests are being added |
| SDK: decision model (Jev) | Done, tested. Thresholds set from a handful of checkouts, not an evaluation |
| SDK with live agent traffic | Not yet: no real ChatGPT, Visa or Mastercard request has gone through it |
| SDK on npm | Not published |
| Dashboard, agent, payments (OBP sandbox, Stripe test mode) | Working, for the demo |
| Accounts and login | Demo only: accounts in a JSON file, client-side login, no database |

## Repository

| Path | What it is |
| ---- | ---------- |
| [`packages/merchant`](packages/merchant/README.md) | `@openbuy/merchant`, the SDK a store installs |
| [`demo`](demo/README.md) | The Next.js app: dashboard, platform API the SDK reports to, the shopping agent on `/agent` and the stores it buys from |
| `demo/agent` | A small command-line agent ([Mastra](https://mastra.ai)), unsigned |
