# Openbuy

Openbuy lets AI agents pay in a store on a person's behalf, within limits that
person set, and keeps proof of every purchase.

The diagram's colors show who does each step:
🟨 person (phone) · 🟪 AI agent · 🟦 store + Openbuy · 🟩 OBP bank or Stripe test · 🟧 dashboard (`localhost:3000`).

```mermaid
---
config:
  flowchart:
    wrappingWidth: 600
---
flowchart TB
    P0["0 · Consent, given once<br/>€300 per purchase<br/>€1,000 per month"]
    B0["Consent + limits<br/>OBP: vrp-consent-requests<br/>counterparty limits"]
    A1["AI agent<br/>(ChatGPT, Claude or demo agent)<br/>sends the signed request<br/>(Web Bot Auth, Ed25519)"]

    subgraph MW["@openbuy/merchant#nbsp;—#nbsp;5#nbsp;checks#nbsp;on#nbsp;the#nbsp;store's#nbsp;server#nbsp;(1‑4#nbsp;deterministic)"]
        direction LR
        C1["1 · Rate limit<br/>#gt;5 attempts in 10 s<br/>→ 429 + block"]
        C2["2 · Who are you?<br/>Web Bot Auth sig.<br/>unsigned → ask OK<br/>(details below ↓)"]
        C3["3 · Stage<br/>/products → browse<br/>/cart → cart<br/>/checkout → pay"]
        C4["4 · Rules<br/>≤ €300 → pay<br/>€300–500 → needs OK<br/>#gt; €500 → block"]
        C5["5 · Risk (Jev)<br/>grey cases only<br/>never decides on its own"]
    end

    D{"Result?"}
    B1["Payment order<br/>OBP: transaction-request (COUNTERPARTY)<br/>Stripe: PaymentIntent<br/>capture_method: manual"]
    P1["/bank page on the phone<br/>«Pay €340 to Demo store?»<br/>[ Yes ]   [ No ]"]
    B3["Payment done<br/>(Stripe: capture)<br/>→ webhook to the store"]
    R6["6 · Signed receipt (JSON)<br/>agent · key used · mandate<br/>rules version · who gave the OK<br/>price shown and charged<br/>IP hash → Visa CE 3.0 evidence"]
    A401["Response to the agent<br/>401 · fake or expired signature<br/>(catalogue and cart stay open)"]
    A2["Response to the agent<br/>200 + receipt id<br/>402 if they say No or<br/>don't answer in 10 min"]
    Q1["Log of every attempt<br/>agent · amount · result · reason<br/>blocked ones with the reason<br/>3D globe with arcs"]
    Q2["Dispute (charge.dispute.created)<br/>Openbuy uploads receipt + signature<br/>+ 3D Secure proof to Stripe<br/>JSON export of the evidence"]

    P0 -->|"once"| B0
    A1 -->|"POST /checkout<br/>€340, signed"| MW
    C1 --> C2 --> C3 --> C4 --> C5
    MW --> D
    D -->|"≤ €300 pays at once<br/>€300–500 with OK"| B1
    D -->|"403 / 429 · blocked<br/>(#gt; €500, too many attempts)"| Q1
    B1 -->|"above threshold: INITIATED<br/>+ challenge (Stripe: 3DS)"| P1
    P1 -->|"Yes + code<br/>(sandbox: 123)"| B1
    B1 -->|"COMPLETED"| B3
    B3 -->|"webhook"| R6
    R6 --> A2
    R6 -->|"saves everything"| Q1
    R6 -->|"if a dispute arrives"| Q2
    D -->|"fake or expired signature"| A401

    classDef person fill:#ffec99,stroke:#1e1e1e,color:#1e1e1e
    classDef agent fill:#d0bfff,stroke:#1e1e1e,color:#1e1e1e
    classDef store fill:#a5d8ff,stroke:#1e1e1e,color:#1e1e1e
    classDef bank fill:#b2f2bb,stroke:#1e1e1e,color:#1e1e1e
    classDef dash fill:#ffd8a8,stroke:#1e1e1e,color:#1e1e1e
    classDef decision fill:#fff3bf,stroke:#1e1e1e,color:#1e1e1e
    class P0,P1 person
    class A1,A2,A401 agent
    class C1,C2,C3,C4,C5,R6 store
    class B0,B1,B3 bank
    class Q1,Q2 dash
    class D decision
    style MW fill:#e7f5ff,stroke:#1971c2,stroke-dasharray:5 5,color:#1971c2
    linkStyle 8,16 stroke:#e03131,color:#e03131
    linkStyle 7,10 stroke:#2f9e44,color:#2f9e44
    linkStyle 9 stroke:#e8590c,color:#e8590c
```

## How it works

Openbuy lets an AI agent (ChatGPT, Claude or a demo agent) pay in a store on a
person's behalf, within limits that person set, and keeps proof of every purchase.
Five actors take part: the person's phone, the AI agent, the store running
Openbuy, the bank (OBP) or Stripe, and the dashboard.

1. **Consent, given once.** The person sets the limits: €300 per purchase and
   €1,000 per month. They are registered with the bank as a consent.
2. **The agent checks out.** It sends `POST /checkout` (for example €340),
   signed with Web Bot Auth (Ed25519).
3. **`@openbuy/merchant` runs 5 checks** on the store's server. Checks 1 to 4
   are deterministic.
   1. **Rate limit:** more than 5 attempts in 10 s → `429` and blocked.
   2. **Who are you?** Verifies the Web Bot Auth signature (see below).
   3. **Stage:** `/products` is browsing, `/cart` is the cart, `/checkout` is paying.
   4. **Rules:** ≤ €300 pays, €300–500 needs the person's OK, > €500 is blocked.
   5. **Risk (Jev):** only for grey cases, and it never decides on its own.
4. **Result.**
   - Fake or expired signature → `401` (the catalogue and cart stay open).
   - Too expensive or too many attempts → `403` / `429`, logged with the reason.
   - Allowed → a payment order goes to the bank (OBP `transaction-request`)
     or Stripe (`PaymentIntent` with `capture_method: manual`).
5. **The person's OK.** Above the threshold, the bank puts the payment in
   `INITIATED` and asks for a challenge (Stripe: 3D Secure). The person sees
   «Pay €340 to Demo store?» on the `/bank` page of their phone. Yes plus the
   code (sandbox: `123`) completes it. Openbuy never sees the phone or the code.
6. **Signed receipt.** When the payment is done, a webhook reaches the store and
   Openbuy writes a signed JSON receipt: agent, key used, mandate, rules version,
   who gave the OK, price shown and charged, and an IP hash (Visa CE 3.0 evidence).
   The agent gets `200` and the receipt id, or `402` if the person says No or
   doesn't answer within 10 minutes.
7. **Dashboard** (`localhost:3000`). Logs every attempt (agent, amount, result,
   reason) on a 3D globe with arcs. If a dispute arrives
   (`charge.dispute.created`), Openbuy uploads the receipt, the signature and the
   3D Secure proof to Stripe, and exports the evidence as JSON.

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
    S3["3 · Every request carries 3 headers<br/>Signature-Agent: chatgpt.com (who signs)<br/>Signature-Input: what is signed<br/>Signature: the signature"]
    S4["4 · @openbuy/merchant (check 2)<br/>reads Signature-Agent<br/>fetches its directory (cached 1 h)<br/>verifies the signature with that key"]
    O1["Valid signature<br/>→ verified agent<br/>the mandate applies (€300 / €1,000)"]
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
- Every request carries three headers: `Signature-Agent` (who signs),
  `Signature-Input` (what is signed) and `Signature`.
- Check 2 reads `Signature-Agent`, fetches that directory (cached for 1 hour) and
  verifies the signature with its key:
  - valid → verified agent, and the mandate applies (€300 / €1,000);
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
| `demo/agent`        | fake agent that signs like ChatGPT (demo only, not a package)                       |
| `demo/`             | demo store + `/bank` on the phone + dashboard with 3D globe (no DB: JSON or memory) |

The SDK's checks, signature verification, approvals and receipts are implemented
and tested (see [The SDK](#the-sdk)), and the demo runs the whole flow with a
simulated payment. Real payments (OBP, Stripe) and signing in the Mastra agent
are still TODO: see [Status](#status).

### Demo notes

- OBP's threshold is ~€1,000: the €300 rule is enforced by Openbuy (say so if asked).
- Openbuy never sees the phone or the code: the bank asks for the OK.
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
it saves there apply to its store within a minute, with no deploy and no new
SDK version, and every decision its store makes shows up in the dashboard's
Activity. If Openbuy can't be reached, the store keeps applying the last
guardrails it received, so Openbuy is never in the way of a checkout.

```mermaid
flowchart LR
    D["Openbuy dashboard<br/>account + API key<br/>guardrails, activity"]
    S["Company's server<br/>@openbuy/merchant"]
    A["AI agent"]
    A -->|"checkout request"| S
    S -->|"reads guardrails (cached, every minute)"| D
    S -->|"reports each decision"| D
    S -->|"allow · ask the person · reject"| A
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

**Decisions are deterministic.** A decision depends only on the policy, the
request and what was already spent: no model and no randomness, so the same
purchase always gets the same answer. The risk hook is advisory and can never
allow or block. Every case in the diagram has a row in the SDK's
[case table](packages/merchant/README.md#every-case) and a test.

**Guardrails can be changed without a deploy.** Every guardrail can be changed,
added or removed in the dashboard, which saves them to the account; stores
using the account's key pick them up at their next refresh. A store that
prefers to keep its guardrails in its repository can pass them as `policy`
instead, without connecting an account (see the SDK README).

### Protocols

The SDK supports five agent protocols. They answer different questions, so they
combine instead of competing, and the SDK translates each into one model that
the checks read.

| Protocol | By | What it answers | In the SDK |
| -------- | -- | --------------- | ---------- |
| [**Web Bot Auth**](https://developers.cloudflare.com/bots/reference/bot-verification/web-bot-auth/) | Cloudflare, proposed as an IETF standard | Who is the agent? It signs each request with its own key, and the store checks it against the public key the agent's company publishes | Signature verified, following the IETF draft |
| [**Trusted Agent Protocol**](https://developer.visa.com/capabilities/trusted-agent-protocol) | Visa, with Cloudflare | Who is the agent, which customer is it acting for, and is it browsing or paying? | Signature verified; body objects bound by nonce and key |
| [**Agent Pay**](https://developer.mastercard.com/merchant-cloud/documentation/tutorials-and-guides/agentic-commerce-guide/21/) | Mastercard | Who is the agent, and which card token does it pay with? | Signature verified |
| [**ACP**](https://github.com/agentic-commerce-protocol/agentic-commerce-protocol) (Agentic Commerce Protocol) | OpenAI and Stripe | How the checkout is done, and the payment token | `API-Version` and `Idempotency-Key` enforced, ACP error shape, token read; allowance as a mandate |
| [**AP2**](https://ap2-protocol.org/ap2/specification/) (Agent Payments Protocol) | Google | Signed mandates: what the person authorized, and for how much | Mandates read and applied; signatures not verified yet |

Three of them (Web Bot Auth, Visa, Mastercard) are the same standard,
[RFC 9421](https://www.rfc-editor.org/rfc/rfc9421.html), with different
parameters, so one verifier handles all three and picks its rules from the
signature's `tag`. A mandate can only make the store's limits stricter: the
effective limit is the minimum of the store's policy and every mandate present.

What the SDK follows from each protocol, and what it doesn't yet, is kept in
one place: the SDK's `PROTOCOLS` export, shown in the dashboard's SDK tab. More
links for each protocol are in the
[SDK README](packages/merchant/README.md#protocols), which is also the full
reference: the policy, every case, approvals, receipts, the debugging trace,
the test agent, and the known gaps.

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
   checkout your stores report through the SDK lands on it. The demo store
   also shows simulated traffic, decided by the SDK's own rules.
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

1. **OpenRouter:** `OPENROUTER_API_KEY`.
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
  src/lib/payments/             payment rails: simulated, Open Bank Project (Direct Login, SANDBOX_TAN), Stripe
  src/mastra/                   Mastra instance, the shopping agent (memory) and its tools (sign every request)
  src/lib/shops.ts, wallet.ts   the four stores and their catalogues; the agent's wallet
  scripts/obp-setup.ts          npm run obp:setup: creates the OBP demo bank and accounts
  src/lib/attempts.server.ts    the globe's in-memory attempt log and its simulator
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

**Data.** There's no database yet: attempts live in memory in the server
process (`attempts.server.ts`) and reset on restart. The demo account runs the
demo store, which also shows **simulated** attempts (labelled "Simulated data")
from a generator decided by the SDK's own `decideCheckout` with the default
guardrails, running only while someone watches. Other accounts start empty.

**Real attempts come from the SDK.** Every checkout decision a store reports
(`POST /api/v1/events`) is also put on that account's globe (`recordOnGlobe` in
`lib/globe-events.ts`), with what was bought (`evaluate`'s `description`) and
where the request came from (`evaluate`'s `location`). The demo store reads
the location from the CDN's geolocation headers (Vercel's `x-vercel-ip-*` or
Cloudflare's `cf-ip*`); on localhost there are none, so the shopping agent
sends a city of its own. A report without a location is drawn from the
store's own city. The store API doesn't check who is asking
(demo auth is client-side), so a real backend must authorize it.

To regenerate the country map (Natural Earth, public domain):

```sh
cd demo
curl -sLO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson
node scripts/build-globe-map.mjs ne_110m_admin_0_countries.geojson
```

## Payment details

The Globe and Activity tabs share one live attempt log (`AttemptsProvider`):
every decision the SDK reports (browse, cart and checkout), plus the demo
store's simulated traffic. The Globe tab shows the latest 12 with a link to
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
  `GET /api/demo-store/[accountId]/transactions/[attemptId]`; simulated
  payments export their generated record, marked as simulated.

The buyer comes from the SDK: `evaluate({ buyer })` for a store's signed-in
customer, else the `buyer` an agent sends (ACP's shape or `{ name, email }`).
"Try it" sends the signed-in person as the buyer. The demo store's simulated
traffic uses made-up `example.com` buyers.

## Settings

The dashboard's Settings tab:

- **Store:** name and location (a city from a short list). The SDK gets the
  name with the guardrails (`store.name` in `GET /api/v1/policy`), within a
  minute and with no deploy, and uses it for approval prompts and receipts
  (`openbuy.merchantName()`). The globe uses the name and the city.
- **API key:** show, copy, rotate. Rotating replaces the key at once, so the
  store needs the new one in `OPENBUY_API_KEY`.
- **SDK connection:** when a store using the key last read the guardrails and
  last reported a decision (kept in memory). The dashboard's own reads send
  `x-openbuy-client: dashboard` and don't count.
- **Account:** ID, email, created.

API: `GET`/`PUT /api/v1/account`, `POST /api/v1/account/key`, all with the key.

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
| SDK: approvals (Yes, No, no answer in 10 min) | Done, tested |
| SDK: signed receipt and dispute evidence | Done, tested |
| SDK on npm | Not published |
| Dashboard: globe, activity, guardrails editor, SDK guide | Working |
| Dashboard: 3D globe with a live log | Working: fed by the SDK's reports, plus simulated traffic for the demo store |
| Accounts and API keys | Working for the demo: accounts in a JSON file, keyed by the email of a client-side login |
| Dashboard access | Client-side demo login only; the account API checks the key, the demo-store routes check nothing |
| Payments (OBP, Stripe) | The agent's stores: OBP sandbox transfers, Stripe test-mode PaymentIntents with holds |
| Design system, homepage, login, signup | Done (demo auth + demo account) |
| Mastra agent | `/agent`: memory, wallet, signed requests (Web Bot Auth), buys from the OBP and Stripe stores. CLI agent in `demo/agent`: unsigned |
