# Openbuy demo app

The Next.js app that shows Openbuy working: a demo store that agents buy from,
the bank page the person approves on, and the dashboard. It is also the public
site (homepage, login, signup).

Run it from the repo root with `npm run dev` (http://localhost:3000). See the
[root README](../README.md) for the whole project and the
[SDK README](../packages/merchant/README.md) for `@openbuy/merchant`.

## Routes

| Route                 | Access    | What                                                        |
| --------------------- | --------- | ----------------------------------------------------------- |
| `/`                   | Public    | Homepage: one hero, the SDK install line and protocol links |
| `/login`, `/signup`   | Public    | Auth forms; the login page shows the demo account           |
| `/dashboard`          | Signed in | Live log of every attempt, with receipts (globe TODO)       |
| `/store`              | Signed in | Demo store: "Buy signed" and "Buy unsigned" per product     |
| `/bank`               | Signed in | The person's bank: approve or decline, with the code        |
| `/rules`              | Signed in | The store's policy and what it does with each price         |
| `/sdk`                | Signed in | SDK quickstart and the protocols, with links                |
| `/design-system`      | Signed in | Design system showcase (`noindex`)                          |
| `/api/products`       | Public    | `GET`: catalogue (browse stage)                             |
| `/api/checkout`       | Public    | `POST { productId }`: the store's checkout, run by the SDK  |
| `/api/checkout/{id}`  | Public    | `GET`: poll an approval. 202, 200 with the receipt, or 402  |
| `/api/approvals`      | Public    | The demo bank: `GET` pending, `POST { id, answer, code }`   |
| `/api/receipts/{id}`  | Public    | `GET`: dispute evidence (signed receipt) for an attempt     |
| `/api/attempts`       | Public    | `GET`: the attempt log shown on the dashboard               |
| `/api/demo-agent`     | Public    | `POST { productId, signed }`: buys as an agent would        |

**Demo account:** `demo@openbuy.dev` / `openbuy-demo`. It is shown on the
homepage and the login page, where "Log in with the demo account" signs in with
one click. The account is created in your browser the first time you use it.

"Signed in" is a client-side guard over the demo auth in `localStorage`, so
these pages are hidden, not protected: their HTML is still served to anyone.
The API routes are open on purpose, since agents call them, but the bank and
demo-agent routes are demo stand-ins with no authentication of their own.

## How it uses the SDK

`src/lib/openbuy.ts` holds the part a store writes: its **policy**, in code.

```ts
export const POLICY = definePolicy({
  version: 'demo-2026-12',
  verified: { autoApproveMax: money(300), blockAbove: money(500), monthlyLimit: money(1000) },
  unknown: { autoApproveMax: money(0), blockAbove: money(300), monthlyLimit: money(300) },
  currencies: ['EUR'],
  approvalTimeoutMs: 10 * 60_000,
});
```

`src/lib/checkout.ts` is the store's checkout. It looks up the product's price,
calls `openbuy.evaluate(request, { amount })`, and then:

| Decision | What the store does | Response |
| -------- | ------------------- | -------- |
| `allow` | "Pays" and signs a receipt | `200 { status: "approved", receipt_id }` |
| `needs_approval` | `requestApproval`, shown on the Bank page | `202 { approval_id, poll }` |
| `reject` | Nothing | `401`, `403`, `422` or `429` with an error code |

The agent polls `GET /api/checkout/{approval_id}`: `202` while waiting, `200`
with the receipt after a Yes, `402` after a No or 10 minutes without an answer.

**The demo agent.** The store page's buttons call `/api/demo-agent`, which sends
the same `POST /api/checkout` a real agent would. "Buy signed" signs it with Web
Bot Auth as a trusted agent, using the SDK's test agent; "Buy unsigned" sends no
signature, like Claude today.

**What is simulated.** The payment: no bank or card is charged, and receipts say
`paymentProvider: "simulated"`. The bank page stands in for the person's bank,
with the sandbox code `123`. Everything else (the checks, the signature, the
approval and its expiry, the signed receipt) is the real SDK.

State lives in the server's memory, so it resets on restart. After changing
`POLICY`, restart the dev server.

## Look

The demo app is styled only with [StyleX](https://stylexjs.com). The base is
**Grok Bot** ([grok.com/product/bot](https://grok.com/product/bot)) in a light
and a dark theme, with **ElevenLabs'** signature color as an accent: painterly
mesh gradients with film grain (their voice "orbs" and gradient panels), used
for orbs, avatars and feature panels. Page backgrounds stay flat, like Grok.
See it all at `/design-system` (after logging in).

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
browser, so it is **not secure**. Swap its four functions for real API calls
before shipping.
