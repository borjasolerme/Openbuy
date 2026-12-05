# Openbuy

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

All three exist as a skeleton: the structure and the numbers from the diagram are in
place, but the checks, the signature, the payments and the receipt are still TODO.

### Demo notes

- OBP's threshold is ~€1,000: the €300 rule is enforced by Openbuy (say so if asked).
- Openbuy never sees the phone or the code: the bank asks for the OK.
- If a step doesn't work within 20 min → simulate it and move on. Code freeze at 15:15.

## Getting started

Needs Node.js 22 or later. This is an npm workspace with three packages:
`packages/merchant`, `demo` and `demo/agent`.

```sh
npm install
npm run dev         # demo app on http://localhost:3000
npm run build       # production build of the demo app
npm run lint        # ESLint (Next.js rules + @stylexjs/eslint-plugin)
npm run typecheck   # all workspaces
```

Routes of the demo app:

| Route                | Access    | What                                               |
| -------------------- | --------- | -------------------------------------------------- |
| `/`                  | Public    | Homepage: one hero, Sign up / Try the demo         |
| `/login`, `/signup`  | Public    | Auth forms; the login page shows the demo account  |
| `/dashboard`         | Signed in | 3D globe + log of the store's attempts, live       |
| `/store`             | Signed in | Demo store, with what the rules do with each price |
| `/bank`              | Signed in | Bank page on the phone (Yes / No)                  |
| `/design-system`     | Signed in | Design system showcase (`noindex`)                 |
| `/api/products`      | Public    | `GET`: catalogue (browse stage)                    |
| `/api/checkout`      | Public    | `POST`: checkout stub, answers `501` for now       |
| `/api/stores/[id]/attempts`        | Public | `GET`: latest attempts of a store (`?limit=`)  |
| `/api/stores/[id]/attempts/stream` | Public | `GET`: new attempts, Server-Sent Events        |

**Demo account:** `demo@openbuy.dev` / `openbuy-demo`. It is shown on the
homepage and the login page, where "Log in with the demo account" signs in with
one click. The account is created in your browser the first time you use it.

"Signed in" is a client-side guard over the demo auth in `localStorage`, so
these pages are hidden, not protected: their HTML is still served to anyone.

Run the agent (needs `ANTHROPIC_API_KEY` and the demo app running):

```sh
npm run agent -- "Buy the noise-cancelling headphones"
```

The agent uses `anthropic/claude-opus-5-5` by default. Set `OPENBUY_AGENT_MODEL`
to use another [Mastra model](https://mastra.ai/models) and `STORE_URL` to point
at another store.

## Structure

```
packages/merchant/              @openbuy/merchant, the SDK the store installs
  src/index.ts                  rules and rate-limit defaults, detectStage(), createOpenbuy() stub
demo/                           Next.js app
  babel.config.js               StyleX Babel plugin
  postcss.config.js             StyleX PostCSS plugin (fills @stylex; in stylex.css)
  src/app/                      root layout (theme script), stylex.css (the only stylesheet)
    page.tsx                    homepage
    (auth)/                     login, signup
    (app)/                      signed-in pages: layout with the guard and app header
      dashboard/, store/, bank/, design-system/
    api/products/, api/checkout/
    api/stores/[storeId]/attempts/  attempt log (GET) and live stream (SSE)
  src/styles/
    tokens.stylex.ts            all tokens, light by default and dark via prefers-color-scheme
    themes.ts                   explicit light and dark themes for the toggle
    effects.ts                  mesh fills per palette, film grain, gradient hairline border
  src/components/
    ui/                         primitives, import from '@/components/ui'
    theme/                      ThemeToggle and the no-flash theme script
    showcase/                   SiteHeader and the pieces of /design-system
    demo/                       DemoPage shell for the signed-in pages
    auth/                       login/signup forms, demo account, route guard
    dashboard/                  StoreDashboard, Globe (React) and globeScene (three.js)
  src/lib/
    products.ts                 catalogue: one product per rule outcome
    auth.ts                     demo auth (localStorage, PBKDF2) + DEMO_ACCOUNT, NOT production-safe
    stores.ts                   the signed-in person's store (demo account → demo store)
    attempts.ts                 Attempt type and labels (client-safe)
    attempts.server.ts          in-memory log per store, recordAttempt(), subscribe(), simulator
  public/globe/                 countries.png + countries.json for the globe (generated)
  scripts/build-globe-map.mjs   builds public/globe/ from Natural Earth countries
demo/agent/                     demo AI agent built with Mastra
  src/agent.ts                  agent + tools (list-products, checkout); signing TODO
  src/cli.ts                    npm run agent -- "<what to buy>"
```

The SDK uses only web-standard `Request` and `Response`, so it isn't tied to
Next.js: the same code can run in Hono, Bun or Express.

## Dashboard globe

`/dashboard` shows every attempt on the signed-in person's store on a 3D globe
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
demo store, whose attempts are **simulated** (labelled "Simulated data") by a
generator that follows the same rules as `@openbuy/merchant` and only runs
while someone watches. Other accounts get their own empty store. When
`/api/checkout` evaluates real requests, it should call `recordAttempt()` and
the globe picks them up live. The store API doesn't check who is asking
(demo auth is client-side), so a real backend must authorize it.

To regenerate the country map (Natural Earth, public domain):

```sh
cd demo
curl -sLO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson
node scripts/build-globe-map.mjs ne_110m_admin_0_countries.geojson
```

## Design system

The demo app is styled only with [StyleX](https://stylexjs.com). The base is
**Grok Bot** ([grok.com/product/bot](https://grok.com/product/bot)) in a light
and a dark theme, with **ElevenLabs'** signature color as an accent: painterly
mesh gradients with film grain (their voice "orbs" and gradient panels), used
for orbs, avatars and feature panels. Page backgrounds stay flat, like Grok.
See it all at `/design-system` (after logging in).

### Light and dark

Light is the default and dark follows the system setting
(`prefers-color-scheme`), so every color, theme-dependent gradient and shadow
token has a `default` (light) and a `[DARK]` value in `tokens.stylex.ts`. The
moon/sun button in the header (`ThemeToggle`) picks one explicitly: it puts the
`lightTheme` or `darkTheme` class from `themes.ts` on `<html>` and saves the
choice in `localStorage`. A small inline script in the root layout applies the
saved theme before first paint, so there is no flash.

`themes.ts` repeats the light and dark values of the tokens, because StyleX
only accepts static values in `createTheme`. Change both files together.

### Components

Import from `@/components/ui`:

| Component       | What                                                                    |
| --------------- | ----------------------------------------------------------------------- |
| `AmbientGlow`   | grainy, blurred mesh light behind content (palette + placement)          |
| `Orb`           | ElevenLabs-style mesh orb with grain, ring, optional halo/spin           |
| `GradientPanel` | feature card washed in mesh + grain, content over an eased scrim         |
| `Button`        | primary, secondary, ghost; 32/36/40px; renders `<Link>` with `href`      |
| `Card`          | solid, panel, glass, outline, glow                                      |
| `ChatBubble`    | Grok Bot chat bubbles (user / agent)                                    |
| `Tag`           | Grok metadata chip                                                      |
| `Field`, `Input`| label, hint, error, a11y wiring                                         |
| `Badge`         | neutral, accent, success, warning, danger, glow                         |
| Typography      | `Heading`, `Text`, `Lead`, `Kicker`, `Eyebrow`, `GradientText`, `Code`  |
| Layout          | `Container`, `Stack`, `Divider`, `Rule` (hairline + tick)               |

### Tokens

All tokens live in [`demo/src/styles/tokens.stylex.ts`](demo/src/styles/tokens.stylex.ts):

| Group | Contents |
| --- | --- |
| `colors` | canvas/surfaces, translucent fills, hairline borders, text tiers, accent and status |
| `hues` | key colors of each mesh palette, for small solid accents |
| `gradients` | five mesh gradients (`meshLavender`, `meshEmber`, `meshDusk`, `meshMoss`, `meshPearl`), `grain`, `iridescent`, gradient border, eased `scrim`, Grok spotlight/sheen, eased fade |
| `radii`, `space`, `sizes` | shape, 4px spacing grid, control/container sizes |
| `fonts`, `fontSizes`, `fontWeights`, `lineHeights`, `tracking` | Geist / Geist Mono type scale |
| `shadows`, `blurs`, `motion` | elevation, glass/glow blur, durations and easings |
| `media` | breakpoints and reduced motion (`defineConsts`, since CSS variables can't be used in `@media`) |

Grok values come from rendering grok.com/product/bot and reading computed
styles. **Light:** canvas `#f8f8f6`, header `rgba(248, 248, 246, 0.92)` over
`blur(12px)`, text `#0a0a0a`, muted text `#7d8187`, hairlines `#e9e9e7`,
feature panels `#f1f1ef` (28px radius) holding `#fdfdfc` cards (16px, a 1px
`#e9e9e7` ring), black `#0a0a0a` pill buttons with `#fdfdfc` text, secondary
buttons with a 12% ring. **Dark:** canvas `#131211`, cards `#181716` (28px
radius, 28px padding, no border), nested panels `#201f1d` (12px, 1px `#2b2927`
+ soft shadow). **Both:** buttons
36px / 14px / weight 550 / -0.2px, secondary buttons with a 12% white ring,
nav links 32px at 60% white, a 57px header at `rgba(19,18,17,.92)` over
`blur(12px)`, headings 68/52/34/24px at 525 or 500, 13px section labels under
a hairline with an 8px white tick, and chat bubbles (`#ecece8` user, 6% white
agent, 16px radius).

ElevenLabs values come from rendering elevenlabs.io: the mesh palettes are
colors sampled from their orbs and gradient panels, and the grain and ring
mirror how those are built (a noise texture at 50% with
`mix-blend-mode: overlay`, plus a hairline inset ring). Their meshes are
painted raster images; here they are layered CSS radial gradients, and the
grain is an inline SVG `feTurbulence` filter, so no assets are copied. The
scrim reuses their eased gradient curve.

Both sites use proprietary fonts, so this uses Geist instead.

### StyleX rules

- Tokens only in `tokens.stylex.ts`, via `stylex.defineVars`.
- Components use `stylex.create` + `{...stylex.props(...)}`. No CSS modules,
  Tailwind or inline styles. The only stylesheet is `demo/src/app/stylex.css`
  (a tiny reset in a lower cascade layer, plus the `@stylex;` directive).
- Borders are always `borderWidth` + `borderStyle` + `borderColor` (or the
  per-side longhands). `@stylexjs/valid-shorthands` fails lint on `border`.
- Components take an `xstyle` prop for overrides:
  `<Button xstyle={styles.wide} />`.

### Setup notes

- StyleX compiles through Babel (`demo/babel.config.js`) and its PostCSS plugin
  (`demo/postcss.config.js`), as in StyleX's official Next.js example.
  Turbopack picks up the Babel config automatically.
- StyleX emits `:hover` rules after `:disabled` rules, so disabled controls use
  `pointer-events: none` instead of overriding every hover color.
- Grain uses `mix-blend-mode: overlay`, which keeps black black, so it only
  textures color. That only works if the grain blends with the page:
  `AmbientGlow` must not create a stacking context (no `isolation`), while
  `Orb`/`GradientPanel` isolate on purpose so grain stays on their mesh.
- `effects.glowBorder` uses `backgroundClip: 'padding-box, border-box'`. This is
  valid CSS, but the StyleX lint rule only accepts one keyword, so that single
  line has an eslint-disable comment.

### Auth is a demo

`demo/src/lib/auth.ts` keeps accounts in `localStorage` with PBKDF2-hashed
passwords, including the demo account (`DEMO_ACCOUNT`). Everything stays in the
browser, so it is **not secure**. Swap its four functions for real API calls
before shipping.

## Status

| Part                              | State                                       |
| --------------------------------- | ------------------------------------------- |
| Design system (StyleX)            | Done: light + dark tokens, primitives       |
| Homepage, login, signup           | Done (demo auth + demo account)             |
| Store catalogue (`/api/products`) | Works                                       |
| Checkout (`/api/checkout`)        | Stub: answers `501`                         |
| 5 checks (`openbuy.evaluate`)     | Stub: throws "Not implemented yet"          |
| Web Bot Auth signing / verify     | TODO                                        |
| Payments (OBP, Stripe)            | TODO                                        |
| Signed receipt                    | TODO                                        |
| Dashboard (3D globe, live log)    | Done, on simulated attempts for the demo store |
| `/bank` page                      | Placeholder styled with the design system   |
| Mastra agent                      | Lists products and calls checkout, unsigned |
