# Openbuy demo app

The Next.js app that shows Openbuy working: a demo store that agents buy from,
the bank page the person approves on, and the dashboard. It is also the public
site (homepage, login, signup).

Run it from the repo root with `npm run dev` (http://localhost:3000). See the
[root README](../README.md) for the whole project and the
[SDK README](../packages/merchant/README.md) for `@openbuy/merchant`.

## Routes

| Route | Access | What |
| ----- | ------ | ---- |
| `/` | Public | Homepage: the hero with the SDK install line, and three feature sections |
| `/login`, `/signup` | Public | Auth forms; the login page shows the demo account |
| `/dashboard` | Signed in | The product, in five tabs (below) |
| `/agent` | Signed in | The shopping agent: chat (Mastra), wallet, bank notifications for approvals |
| `/design-system` | Dev only | Design system showcase. A 404 in a production build |
| `POST /api/v1/accounts` | Open (demo) | `{ email }` → the account and its API key, created the first time |
| `GET`, `PUT /api/v1/policy` | API key | The account's guardrails. The SDK reads them; the dashboard saves them |
| `POST /api/v1/policy/preview` | Open | Checks a draft without saving it, so the editor can show mistakes |
| `GET`, `POST /api/v1/events` | API key | Decisions and approvals: reported by the SDK, read by the dashboard |
| `POST /api/v1/review` | API key | `{ signals }` → `{ model, probabilities }`: the decision model for an unclear checkout, asked by the SDK when Settings switch it on |
| `/api/demo-store/{accountId}/products` | Open | The demo store's catalogue |
| `/api/demo-store/{accountId}/checkout` | Open | `POST { productId }`: the demo store's checkout, run by the SDK |
| `/api/demo-store/{accountId}/checkout/{id}` | Open | `GET`: poll an approval. 202, 200 with the receipt, or 402 |
| `/api/demo-store/{accountId}/approvals` | Open (demo) | Stands in for the person's bank: `GET` list, `POST { id, answer, code }` |
| `/api/demo-store/{accountId}/receipts/{id}` | Open (demo) | Dispute evidence (signed receipt) for an attempt |
| `GET /api/shops` | Open | The agent's four stores, how each is paid, and whether its payments are set up |
| `/api/shops/{shopId}/products`, `/checkout`, `/checkout/{id}`, `/approvals` | Open (demo) | A store run by the SDK; the money moves through OBP or Stripe. Connected to `acct_demo` |
| `/receipt/{shopId}/{attemptId}` | Anyone with the link | The shopper's receipt page: the purchase, the signature check, download |
| `GET /api/shops/{shopId}/receipts/{attemptId}` | Anyone with the link | The confirmation, the signed receipt and whether its signature is valid |
| `POST /api/shops/{stripe store}/webhook` | Stripe signature | Stripe test-mode events (`npm run stripe:listen -w @openbuy/demo`) |
| `POST`, `GET /api/agent/chat` | API key | The agent's chat (AI SDK stream) and its history from memory. Spends OpenRouter credit |
| `GET`, `DELETE /api/agent/wallet` | API key | The agent's wallet for a chat session; DELETE starts over |

**The dashboard's tabs** (`/dashboard#globe`, `#activity`, `#guardrails`, `#sdk`, `#settings`):

| Tab | What |
| --- | ---- |
| Globe | Every attempt on a 3D globe, 24-hour totals and the latest attempts |
| Activity | The log of every attempt with its receipt |
| Guardrails | Change, add or remove the account's guardrails, and save them |
| SDK | How to add the SDK, and what it follows from each protocol, with links |
| Settings | Store name and location, decision model, API key, SDK connection, account |

**Demo account:** `demo@openbuy.dev` / `openbuy-demo`. It is shown on the
login page, where "Log in with the demo account" signs in with one click. Its platform account has the fixed id `acct_demo`, so the Mastra demo
agent can find its store.

**Accounts.** Opening the dashboard gets, or creates the first time, the
platform account for the signed-in email, with its API key. Accounts,
guardrails and events are kept in `demo/.data/platform.json` (gitignored).

**Access is not real yet.** The login is a client-side demo, and
`POST /api/v1/accounts` trusts the email it is given, so anyone can get any
account's key through it. The account API itself checks the key. The routes
marked "Open (demo)" check nothing. A real platform needs server-side
authentication, keys shown only to the signed-in owner, and a database.

## How it uses the SDK

The demo store is a customer of the platform like any other. `src/lib/openbuy.ts`
creates one SDK client per account, connected with that account's key:

```ts
createOpenbuy({
  merchant: 'Demo store',
  account: { apiKey, endpoint: origin, refreshMs: 2_000 }, // 2 s so changes show at once in the demo
  trustedAgents: [agent.trusted({ keys: true })],
  receiptSigningKey: privateJwk,
});
```

So the Guardrails tab saves to the account (`PUT /api/v1/policy`), the demo
store reads them through the SDK, and its decisions reach Activity through the
SDK's reports (`POST /api/v1/events`). A company's store uses the same path.

`src/lib/checkout.ts` is the demo store's checkout. It looks up the product's
price, calls `openbuy.evaluate(request, { amount })`, and then:

| Decision | What the store does | Response |
| -------- | ------------------- | -------- |
| `allow` | "Pays" and signs a receipt | `200 { status: "approved", receipt_id }` |
| `needs_approval` | `requestApproval`, shown in the Activity tab | `202 { approval_id, poll }` |
| `reject` | Nothing | `400`, `401`, `403`, `422` or `429` with an error code |

The agent polls the `poll` URL it was given: `202` while waiting, `200`
with the receipt after a Yes, `402` after a No or 10 minutes without an answer.

**The shopping agent.** `/agent` talks to a Mastra agent whose tools send the
same requests a real agent would, signed with Web Bot Auth as "Openbuy shopping
agent" (the SDK's test agent, trusted by every store). It passes on where the
person chatting with it is, the way a CDN would, so the purchase is drawn from
there on the globe. On localhost that is the location of the server's own
public IP, looked up once an hour.

**What is simulated.** Only the shopper. Their bank app is the notification in the
chat (sandbox code `123`), and their money is the agent's wallet plus an OBP
sandbox account or Stripe's test card. The payments themselves go through the
real Open Bank Project sandbox and Stripe test mode, and everything else (the
checks, the signature, the guardrails, the approval and its expiry, the signed
receipt) is the real SDK.

Accounts, guardrails and the activity log survive a restart (the JSON file). The
demo store's pending approvals and receipts are in memory and reset.

## Dashboard: the globe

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

**Data.** Everything on the globe and in Activity is real. It is what the
account's stores reported through the SDK. There is no database yet. The live log is in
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

## Dashboard: payment details

The Globe and Activity tabs share one live attempt log (`AttemptsProvider`)
with every decision the SDK reports (browse, cart and checkout). The Globe tab shows the latest 12 with a link to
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
- **Answer and receipt:** the person's answer for "needs OK" payments, live,
  and the signed receipt once paid.
- **Logs:** View or Download JSON with everything logged for that transaction:
  the SDK's full decision (identity, intent, limits, mandates, checks), the
  events it reported, the approval record and the signed receipt with its
  public key. Payment tokens are redacted. It comes from
  `GET /api/demo-store/[accountId]/transactions/[attemptId]`, which also
  finds purchases made at the shopping agent's stores.

The buyer comes from the SDK: `evaluate({ buyer })` for a store's signed-in
customer, else the `buyer` an agent sends (ACP's shape or `{ name, email }`).
The shopping agent does not send a buyer yet.

## Dashboard: settings

The dashboard's Settings tab:

- **Store:** name and location (a city from a short list). The SDK gets the
  name with the guardrails (`store.name` in `GET /api/v1/policy`), within a
  minute and with no deploy, and uses it for approval prompts and receipts
  (`openbuy.merchantName()`). The globe uses the name and the city.
- **Decision model (optional):** Off, Advise or Decide, for the checkouts the
  guardrails send to the person (see
  [Review](../README.md#review-an-optional-decision-model)). The SDK gets it with the
  guardrails (`review.mode`), and asks Openbuy's model at
  `POST /api/v1/review`. The card shows which model answers on this server.
- **API key:** show, copy, rotate. Rotating replaces the key at once, so the
  store needs the new one in `OPENBUY_API_KEY`.
- **SDK connection:** when a store using the key last read the guardrails and
  last reported a decision (kept in memory). The dashboard's own reads send
  `x-openbuy-client: dashboard` and don't count.
- **Account:** ID, email, created.

API: `GET`/`PUT /api/v1/account`, `POST /api/v1/account/key`, `POST /api/v1/review`, all with the key.

## Look

The demo app is styled only with [StyleX](https://stylexjs.com). The base is
Grok Bot ([grok.com/product/bot](https://grok.com/product/bot)) in a light
and a dark theme, with ElevenLabs' signature color as an accent: painterly
mesh gradients with film grain (their voice "orbs" and gradient panels), used
for orbs, avatars and feature panels. Page backgrounds stay flat, like Grok.
See it all at `/design-system` while running `npm run dev` (it is not part of a production build).

## Light and dark

Light is the default and dark follows the system setting
(`prefers-color-scheme`), so every color, theme-dependent gradient and shadow
token has a `default` (light) and a `[DARK]` value in `tokens.stylex.ts`. The
moon/sun button in the header (`ThemeToggle`) picks one explicitly: it puts the
`lightTheme` or `darkTheme` class from `themes.ts` on `<html>` and saves the
choice in `localStorage`. A small inline script in the root layout applies the
saved theme before first paint, so there is no flash.

`themes.ts` repeats the light and dark values of the tokens, because StyleX
only accepts static values in `createTheme`. Change both files together.

## Components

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

## Tokens

All tokens live in [`src/styles/tokens.stylex.ts`](src/styles/tokens.stylex.ts):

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

## StyleX rules

- Tokens only in `tokens.stylex.ts`, via `stylex.defineVars`.
- Components use `stylex.create` + `{...stylex.props(...)}`. No CSS modules,
  Tailwind or inline styles. The only stylesheet is `src/app/stylex.css`
  (a tiny reset in a lower cascade layer, plus the `@stylex;` directive).
- Borders are always `borderWidth` + `borderStyle` + `borderColor` (or the
  per-side longhands). `@stylexjs/valid-shorthands` fails lint on `border`.
- Components take an `xstyle` prop for overrides:
  `<Button xstyle={styles.wide} />`.

## Setup notes

- StyleX compiles through Babel (`babel.config.js`) and its PostCSS plugin
  (`postcss.config.js`), as in StyleX's official Next.js example.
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

## Auth is a demo

`src/lib/auth.ts` keeps accounts in `localStorage` with PBKDF2-hashed
passwords, including the demo account (`DEMO_ACCOUNT`). Everything stays in the
browser, so it is not secure. Swap its four functions for real API calls
before shipping.
