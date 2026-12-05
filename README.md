# Openbuy

Next.js (App Router, TypeScript) app with a design system built only on
[StyleX](https://stylexjs.com).

The look combines **Grok's** minimal dark UI (measured on grok.com/product/bot:
warm #131211 canvas, borderless 28px cards, solid #2b2927 hairlines, white
36px pill buttons, tight 525-weight headlines) with **ElevenLabs'** signature color: painterly mesh gradients with
film grain (their voice "orbs" and gradient panels), used for orbs, avatars
and feature panels. Page backgrounds stay flat, like Grok.

## Getting started

```sh
npm install
npm run dev        # http://localhost:3000
npm run build && npm start
npm run lint       # ESLint + @stylexjs/eslint-plugin
npm run typecheck
```

Routes:

| Route | What |
| --- | --- |
| `/` | Design system showcase: every token and component |
| `/signup`, `/login` | Auth forms built from the primitives |
| `/account` | Signed-in page (client-side guard) |

## Structure

```
src/
  styles/
    tokens.stylex.ts   all tokens (stylex.defineVars), media queries (defineConsts)
    effects.ts         mesh fills per palette, film grain, gradient hairline border
  components/
    ui/                primitives, import from '@/components/ui'
      AmbientGlow      grainy, blurred mesh light behind content (palette + placement)
      Orb              ElevenLabs-style mesh orb with grain, ring, optional halo/spin
      GradientPanel    feature card washed in mesh + grain, content over an eased scrim
      Button           primary | secondary | ghost; 32/36/40px; renders <Link> with href
      Card             solid | panel | glass | outline | glow
      ChatBubble       Grok Bot chat bubbles (user / agent)
      Tag              Grok metadata chip
      Field, Input     label, hint, error, a11y wiring
      Badge            neutral | accent | success | warning | danger | glow
      Typography       Heading, Text, Lead, Kicker, Eyebrow, GradientText, Code
      Layout           Container, Stack, Divider, Rule (hairline + tick)
    showcase/          pieces of the / page
    auth/              login/signup/account client components
  lib/auth.ts          demo auth (localStorage, PBKDF2), NOT production-safe
  app/                 routes, root layout, stylex.css
```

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
styles: canvas `#131211`, cards `#181716` (28px radius, 28px padding, no
border), nested panels `#201f1d` (12px, 1px `#2b2927` + soft shadow), buttons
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

### Setup notes

- StyleX compiles through Babel (`babel.config.js`) and its PostCSS plugin
  (`postcss.config.js`), as in StyleX's official Next.js example. Turbopack
  picks up the Babel config automatically.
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
passwords. Everything stays in the browser, so it is **not secure**. Swap its
four functions for real API calls before shipping.
