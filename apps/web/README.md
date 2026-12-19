# Openbuy web app

[openbuy.dev](https://www.openbuy.dev): the homepage, sign-up and login, the
dashboard where a merchant sets its guardrails and watches what agents do, and
the API the SDK talks to. Next.js 16 on Vercel, Postgres on Neon, sign-in with
[Better Auth](https://better-auth.com).

Run it from the repo root (setup in the [root README](../README.md#run-the-dashboard-yourself)).
The SDK is documented in its own [README](../packages/merchant/README.md).

## Routes

| Route | Access | What |
| ----- | ------ | ---- |
| `/` | Public | Homepage: the hero with the SDK install line, and three feature sections |
| `/login`, `/signup` | Signed out | Forms. Signed-in users go to the dashboard |
| `/verify-email`, `/email-verified` | Public | "Check your inbox" after sign-up, and where the confirmation link lands |
| `/forgot-password`, `/reset-password` | Public | Ask for a reset link by email, and choose a new password from it |
| `/two-factor` | Mid-login | The code from the authenticator app, or a backup code |
| `/dashboard` | Signed in | The product, in five tabs (below). `src/proxy.ts` sends everyone else to `/login` |
| `/api/auth/*` | Public | Better Auth: sign-up, login, logout, session |
| `GET /api/v1/policy` | API key or session | The guardrails. With the key (the SDK), also the merchant name and review setting |
| `PUT /api/v1/policy` | Session | Save the guardrails. Every server using the key picks them up at its next refresh |
| `POST /api/v1/policy/preview` | Session | Check a draft without saving it, so the editor can show mistakes |
| `POST`, `GET /api/v1/events` | API key | Decisions and approvals reported by the SDK |
| `POST /api/v1/review` | API key | `{ signals }` → `{ model, answers }`: the decision model for an unclear checkout, asked by the SDK when Settings switch it on |
| `GET /api/v1/attempts` | Session | The latest attempts, built from the events |
| `GET /api/v1/attempts/stream` | Session | New and updated attempts, live (Server-Sent Events) |
| `GET /api/v1/attempts/{attemptId}` | Session | Every event reported for one attempt |
| `GET`, `PUT /api/v1/account` | Session | Settings: business profile, decision model, connection |
| `POST /api/v1/account/key` | Session | Create or replace the API key. The key is in this response only |

**The dashboard's tabs** (`/dashboard#globe`, `#activity`, `#guardrails`, `#sdk`, `#settings`):

| Tab | What |
| --- | ---- |
| Globe | Every attempt on a 3D globe, 24-hour totals and the latest attempts |
| Activity | The log of every attempt, with filters |
| Guardrails | Change, add or remove the account's guardrails, and save them |
| SDK | The API key, how to add the SDK, and what it follows from each protocol |
| Settings | Business name and location, decision model, API key, SDK connection, security (password, two-factor login), account |

## Data

Postgres, through one `pg` pool (`src/lib/db.ts`) shared by Better Auth and
the platform:

| Table | What |
| ----- | ---- |
| `user`, `session`, `account`, `verification`, `rateLimit`, `twoFactor` | Better Auth's own: users, sessions (an httpOnly cookie), password hashes, email and reset tokens, login rate limits, authenticator keys and encrypted backup codes |
| `openbuy_account` | One per user: the API key's hash and last 4 characters, business profile, decision model, guardrails, last SDK contact |
| `openbuy_event` | Every decision and approval the SDK reported, as sent. The latest 10,000 per account are kept |
| `openbuy_rate_limit` | Counters for the API's rate limits |

`npm run db:migrate` creates or updates them as the owner role: Better Auth's
migration first, then [`db/schema.sql`](db/schema.sql). Both can run again
safely.

## Security

**Database.**

- The app runs as `openbuy_app`, a role that reads and writes rows and nothing
  else: it cannot create, alter or drop tables, create roles, or bypass
  row-level security. Its statements stop after 10 seconds. Migrations run as
  the owner. `db/schema.sql` creates the role without a password; set one with
  `alter role openbuy_app login password '…'` and put its pooled connection
  string in `DATABASE_URL_APP`.
- Row-level security is on for every table, with a policy for `openbuy_app`
  only, so any other role that can log in sees nothing.
- Every column is checked: lengths, allowed values, JSON shape and size.
- Connections use TLS with the certificate and host name verified
  (`sslmode=verify-full`, whatever the URL asks for).

**Login (Better Auth).**

- A new account must confirm its email from a link (valid 1 hour) before it
  can log in. Logging in with an unconfirmed address sends a fresh link.
  Emails go through Resend (`src/lib/email.ts`, `RESEND_API_KEY`), or through
  Cloudflare Email Sending with `MAILER_PROVIDER=cloudflare`
  (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_EMAIL_API_TOKEN`), from
  `no-reply@openbuy.dev`. Only the chosen provider sends: a failure is not
  retried through the other. The Cloudflare account's quota is shared with
  other apps, so each Cloudflare email first takes one of Openbuy's 20 a day
  (UTC, counted in `openbuy_rate_limit`) and then one from the account's
  shared ledger (`MAIL_QUOTA_URL`, `MAIL_QUOTA_TOKEN`). If either says no, or
  can't be reached, the email goes through Resend.
  Without credentials in development the emails are printed to the server
  console.
- A forgotten password is reset from an emailed link that works once, for 1
  hour, and logs out every other session. The form answers the same whether
  or not the address has an account. Changing the password in Settings also
  logs out the other sessions.
- Two-factor login (Settings → Security): an authenticator app (TOTP) and 10
  backup codes, stored encrypted, each usable once. After 10 wrong codes the
  account is locked for 15 minutes. "Trust this device" skips the code for 30
  days on that browser. There are no email codes: whoever reads the email can
  already reset the password, so they would not be a second factor.
- Passwords are hashed with scrypt, need 8 to 128 characters, and are refused
  when they appear in a known breach (Have I Been Pwned; only the first 5
  characters of the password's SHA-1 hash leave the server).
- The session is an httpOnly, SameSite=Lax cookie, Secure on Vercel, valid 7
  days and extended once a day while used. Logging out deletes it.
- Rate limits per IP, in the database so they hold across instances: 5
  sign-ins, password changes and two-factor codes a minute; 5 sign-ups, reset
  emails and confirmation emails an hour. On Vercel the IP comes from
  `x-real-ip`, which clients cannot set.

**API.**

- A merchant's server sends the account's API key (192 random bits). The
  platform keeps only its SHA-256 hash and shows the key once.
- The key reads the guardrails and reports events; it cannot change the
  guardrails or see the dashboard. Creating or replacing a key needs a login
  from the last 12 hours.
- Every dashboard route reads the account from the session, never from the
  request, and refuses a write whose `Origin` is another site.
- Rate limits per account: 1,200 events, 600 guardrail reads and 120 reviews
  a minute (each review is a paid model call), 10 new keys an hour.
- Every response sends HSTS, `X-Frame-Options: DENY`, `nosniff`, a referrer
  policy and a CSP that blocks framing.

**Deployments.** Only `main` deploys (production). Vercel skips every other
build (`ignoreCommand` in `vercel.json`), and Preview has no database or auth
secrets, so no branch can reach production data.

**Not built yet:** deleting an account from the dashboard, and passkeys.

## Dashboard: the globe

The dashboard's Globe tab shows every attempt the signed-in merchant's SDK reported, on a 3D globe
(three.js), with an arc from where the agent's request came from to the merchant,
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

**Data.** Everything on the globe and in Activity is what the account's servers
reported through the SDK (`POST /api/v1/events`), kept in the `openbuy_event`
table. `lib/activity.ts` turns those events into attempts: each decision is
one attempt, with what was bought (`evaluate`'s `description`) and where the
request came from (`evaluate`'s `location`, which the merchant reads from its
CDN's geolocation headers). A report without a location is drawn from the
merchant's own city.

**Live.** The dashboard loads the latest 500 attempts, then opens
`/api/v1/attempts/stream` (Server-Sent Events) from the last event it got. A
merchant's report can reach any server instance, so the stream reads the
database for new events every 1.5 seconds. It closes after 4 minutes, before
the function's time limit, and the browser reconnects from the last event id.

**An arc per state.** A purchase that needs the person's OK flies once in the
"needs OK" color; when the answer arrives it flies again in the final color
(paid, or refused), and the totals move with it (`currentOutcome`). An approval
nobody answered within 10 minutes is shown as expired.

To regenerate the country map (Natural Earth, public domain):

```sh
cd apps/web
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

- **Buyer:** who the purchase was for (name and email), as the merchant or the
  agent sent it. An agent's claim isn't verified, and the panel says so.
- **Agent:** its name, whether it was verified and with which protocol, and the
  domain that signed (`Signature-Agent`).
- **Decision:** why (reason, refusal code), the guardrails version, and every
  check that ran (rate limit, identity, stage, guardrails), passed or failed.
- **Request:** time, where it came from, the attempt id.
- **Answer:** the person's answer for "needs OK" payments, live.
- **Logs:** View or Download JSON with the summary and every event the merchant's
  SDK reported for that attempt (`GET /api/v1/attempts/[attemptId]`). Payment
  tokens are never included. The signed receipt stays with the merchant, which
  serves it to the shopper.

The buyer comes from the SDK: `evaluate({ buyer })` for a merchant's signed-in
customer, else the `buyer` an agent sends (ACP's shape or `{ name, email }`).

## Dashboard: settings

The dashboard's Settings tab:

- **Business:** name and location (a city from a short list). The SDK gets the
  name with the guardrails (`store.name` in `GET /api/v1/policy`), within a
  minute and with no deploy, and uses it for approval prompts and receipts
  (`openbuy.merchantName()`). The globe uses the name and the city.
- **Decision model (optional):** Off, Advise or Decide, for the checkouts the
  guardrails send to the person (see
  [Review](../README.md#review-an-optional-decision-model)). The SDK gets it with the
  guardrails (`review.mode`), and asks Openbuy's model at
  `POST /api/v1/review`. The card shows which model answers on this server.
- **API key:** create or replace. Openbuy stores only its SHA-256 hash, so the
  full key is shown once, when it is created; after that the dashboard shows
  its last 4 characters. Replacing it stops the old key at once, so the merchant
  needs the new one in `OPENBUY_API_KEY`.
- **SDK connection:** when a merchant using the key last read the guardrails and
  last reported a decision. Only reads with the API key count.
- **Account:** ID, email, created.

API: `GET`/`PUT /api/v1/account` and `POST /api/v1/account/key` with the session; `POST /api/v1/review` with the key.

## Look

Styled only with [StyleX](https://stylexjs.com). The base is Grok Bot
([grok.com/product/bot](https://grok.com/product/bot)) in a light and a dark
theme, with ElevenLabs' signature color as an accent. Page backgrounds stay
flat, like Grok.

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
| `Button`        | primary, secondary, ghost; 32/36/40px; renders `<Link>` with `href`      |
| `Card`          | solid, panel, glass, outline, glow                                      |
| `CodeBlock`     | scrollable block of code                                                |
| `Checkbox`      | checkbox with label and hint                                            |
| `LogoMark`      | the Openbuy orb                                                         |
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
  textures color.
- `effects.glowBorder` uses `backgroundClip: 'padding-box, border-box'`. This is
  valid CSS, but the StyleX lint rule only accepts one keyword, so that single
  line has an eslint-disable comment.
