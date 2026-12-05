import * as stylex from '@stylexjs/stylex';

/**
 * Openbuy design tokens.
 *
 * Base: Grok Bot (grok.com/product/bot), light and dark. Light, measured from
 * its computed styles: #f8f8f6 canvas, #f1f1ef 28px feature panels with
 * #fdfdfc nested cards, #e9e9e7 hairlines, #0a0a0a 36px pill buttons, #7d8187
 * muted text, 525-weight tight headlines. Dark: warm near-black canvas
 * (#131211), #181716 cards, #2b2927 hairlines, white pill buttons.
 *
 * Colors, the theme-dependent gradients and shadows follow the system setting
 * through `prefers-color-scheme`; themes.ts adds explicit light/dark themes for
 * the toggle.
 *
 * Color: ElevenLabs' visual signature, i.e. painterly mesh gradients with
 * film grain (their voice "orbs" and gradient panels). The palettes below were
 * sampled from elevenlabs.io renders. Their site uses raster images plus a
 * noise texture blended with `overlay`. Here the meshes are layered CSS radial
 * gradients and the grain is an inline SVG turbulence filter.
 *
 * StyleX constraints that shape this file:
 * - Values are evaluated at compile time, so only literals, constants and
 *   template strings built from constants are allowed (no functions).
 * - Tokens of one defineVars group can't reference another group, so
 *   gradients are built from the constants below, not from `hues.*`.
 */

/* ---------------------------------------------------------------- *
 * Source palettes (compile-time constants, sampled from elevenlabs.io)
 * ---------------------------------------------------------------- */

const LAVENDER = {
  base: '#9f84d2',
  deep: '#9f7dd3',
  pink: '#f7a7f4',
  lilac: '#c2b9fb',
  peach: '#fdcfc8',
  periwinkle: '#8aa1fc',
  mist: '#cad3fc',
} as const;

const EMBER = {
  apricot: '#ffae6f',
  tangerine: '#ffa863',
  coral: '#fe8a59',
  flame: '#ff8052',
  blaze: '#fd5f2f',
  terracotta: '#e56135',
  rust: '#b03318',
} as const;

const DUSK = {
  navy: '#243c85',
  indigo: '#3b3f87',
  crimson: '#b04148',
  plum: '#8e5790',
  orchid: '#a55f97',
  wine: '#834052',
} as const;

const MOSS = {
  olive: '#5d4401',
  bronze: '#685303',
  fern: '#72975c',
  sage: '#85b375',
  pine: '#2c6544',
} as const;

const PEARL = {
  white: '#f6f5f2',
  shell: '#eaeae8',
  mist: '#dae0da',
  sage: '#c4d0c8',
  blush: '#f3e5e4',
  stone: '#b5afae',
} as const;

/** Dark values apply when the system prefers dark (themes.ts adds a manual toggle). */
const DARK = '@media (prefers-color-scheme: dark)';

// Card surfaces, also used under gradient borders (see gradients.glowBorder).
const SURFACE_LIGHT = '#f1f1ef';
const SURFACE_DARK = '#181716';

/* ---------------------------------------------------------------- *
 * Color
 * ---------------------------------------------------------------- */

export const colors = stylex.defineVars({
  // Canvas and surfaces (grok.com/product/bot)
  bg: { default: '#f8f8f6', [DARK]: '#131211' },
  bgSubtle: { default: '#f2f2f0', [DARK]: '#161514' },
  surface: { default: '#f1f1ef', [DARK]: '#181716' },  // feature cards
  surfaceRaised: { default: '#fdfdfc', [DARK]: '#201f1d' },  // panels nested inside cards
  surfaceGlass: { default: 'rgba(252, 252, 252, 0.65)', [DARK]: 'rgba(28, 28, 26, 0.62)' },  // app-window shell
  chrome: { default: 'rgba(248, 248, 246, 0.92)', [DARK]: 'rgba(19, 18, 17, 0.92)' },  // sticky header, over a 12px blur
  windowFrame: { default: '#fdfdfc', [DARK]: '#201f1d' },  // app window: solid frame
  windowSidebar: { default: '#f9f9f8', [DARK]: '#1b1b19' },  // app window: sidebar pane
  windowMain: { default: '#fcfcfc', [DARK]: '#252524' },  // app window: main pane
  windowRed: { default: '#ff5f57', [DARK]: '#ff5f57' },  // app-window traffic lights
  windowYellow: { default: '#ffbd2e', [DARK]: '#ffbd2e' },
  windowGreen: { default: '#28c840', [DARK]: '#28c840' },

  // Translucent fills, layered over any surface
  fill: { default: 'rgba(16, 16, 0, 0.04)', [DARK]: '#ffffff0f' },
  fillHover: { default: 'rgba(10, 10, 10, 0.055)', [DARK]: '#ffffff1f' },
  fillActive: { default: 'rgba(10, 10, 10, 0.08)', [DARK]: '#ffffff2e' },

  // Borders: solid hairline, plus a ring on controls
  borderSubtle: { default: '#f0f0ee', [DARK]: '#211f1e' },
  border: { default: '#e9e9e7', [DARK]: '#2b2927' },
  borderStrong: { default: '#d9d9d6', [DARK]: '#3d3a37' },
  borderControl: { default: 'rgba(37, 37, 37, 0.12)', [DARK]: 'rgba(255, 255, 255, 0.12)' },
  borderFocus: { default: 'rgba(10, 10, 10, 0.36)', [DARK]: '#ffffff5c' },

  // Text
  textStrong: { default: '#0a0a0a', [DARK]: '#ffffff' },  // headings and highlighted lead phrases
  text: { default: '#0a0a0a', [DARK]: '#fcfcfc' },
  textBody: { default: 'rgba(37, 37, 37, 0.75)', [DARK]: 'rgba(255, 255, 255, 0.75)' },  // card descriptions
  textNav: { default: 'rgba(37, 37, 37, 0.6)', [DARK]: 'rgba(255, 255, 255, 0.6)' },  // idle nav links, ghost buttons
  textSecondary: { default: '#7d8187', [DARK]: '#9e9e9e' },
  textTertiary: { default: '#9b9ea3', [DARK]: '#858585' },
  textDisabled: { default: '#b8babe', [DARK]: '#636363' },
  textInverse: { default: '#fdfdfc', [DARK]: '#201f1d' },  // on white buttons
  textOnMedia: { default: 'rgba(255, 255, 255, 0.78)', [DARK]: 'rgba(255, 255, 255, 0.78)' },

  // Solid emphasis: Grok's primary action: black on light, white on dark
  emphasis: { default: '#0a0a0a', [DARK]: '#ffffff' },
  emphasisHover: { default: '#2a2a2a', [DARK]: '#e8e8e5' },

  // Chat bubbles
  bubbleUser: { default: '#0a0a0a', [DARK]: '#ecece8' },
  bubbleUserText: { default: '#fdfdfc', [DARK]: '#141414' },
  bubbleAgent: { default: 'rgba(16, 16, 0, 0.04)', [DARK]: 'rgba(255, 255, 255, 0.06)' },
  bubbleAgentText: { default: '#0a0a0a', [DARK]: '#f2f2f2' },

  // Accent and status
  accent: { default: '#2f6fed', [DARK]: '#64b5ff' },
  accentHover: { default: '#1f5ad6', [DARK]: '#8ec9ff' },
  accentSubtle: { default: 'rgba(47, 111, 237, 0.1)', [DARK]: 'rgba(100, 181, 255, 0.12)' },
  success: { default: '#1f8a65', [DARK]: '#00c972' },
  successSubtle: { default: 'rgba(31, 138, 101, 0.1)', [DARK]: 'rgba(0, 201, 114, 0.12)' },
  warning: { default: '#a86400', [DARK]: '#f1b467' },
  warningSubtle: { default: 'rgba(214, 138, 0, 0.12)', [DARK]: 'rgba(241, 180, 103, 0.12)' },
  danger: { default: '#cf2d56', [DARK]: '#fc6b83' },
  dangerSubtle: { default: 'rgba(207, 45, 86, 0.1)', [DARK]: 'rgba(252, 107, 131, 0.12)' },
  focusRing: { default: 'rgba(47, 111, 237, 0.4)', [DARK]: 'rgba(100, 181, 255, 0.5)' },

  // Dashboard globe: blue water (ocean, rim/halo), neutral grey land dots
  globeOcean: { default: '#c9d8fb', [DARK]: '#0f2550' },
  globeRim: { default: '#8fa9ec', [DARK]: '#2c5bc4' },
  globeDot: { default: '#9b9ea3', [DARK]: '#858585' },
});

/** Key colors of each mesh palette, for small solid accents (dots, icons, charts). */
export const hues = stylex.defineVars({
  lavender: LAVENDER.base,
  pink: LAVENDER.pink,
  lilac: LAVENDER.lilac,
  peach: LAVENDER.peach,
  periwinkle: LAVENDER.periwinkle,
  ember: EMBER.coral,
  apricot: EMBER.apricot,
  rust: EMBER.rust,
  navy: DUSK.navy,
  crimson: DUSK.crimson,
  orchid: DUSK.orchid,
  fern: MOSS.fern,
  sage: MOSS.sage,
  pine: MOSS.pine,
  pearl: PEARL.shell,
});

/* ---------------------------------------------------------------- *
 * Gradients
 * ---------------------------------------------------------------- */

export const gradients = stylex.defineVars({
  // Mesh gradients: several soft color pools over a base wash. Always pair
  // with `grain` (see effects.grain) for the ElevenLabs texture.
  meshLavender:
    `radial-gradient(at 78% 18%, ${LAVENDER.pink} 0, transparent 45%), ` +
    `radial-gradient(at 18% 82%, ${LAVENDER.peach} 0, transparent 45%), ` +
    `radial-gradient(at 86% 78%, ${LAVENDER.periwinkle} 0, transparent 50%), ` +
    `radial-gradient(at 55% 42%, ${LAVENDER.mist} 0, transparent 40%), ` +
    `radial-gradient(at 18% 20%, ${LAVENDER.base} 0, transparent 55%), ` +
    `linear-gradient(160deg, ${LAVENDER.lilac}, ${LAVENDER.deep} 55%, ${LAVENDER.periwinkle})`,
  meshEmber:
    `radial-gradient(at 22% 14%, ${EMBER.apricot} 0, transparent 50%), ` +
    `radial-gradient(at 86% 58%, ${EMBER.tangerine} 0, transparent 40%), ` +
    `radial-gradient(at 14% 86%, ${EMBER.rust} 0, transparent 50%), ` +
    `radial-gradient(at 68% 92%, ${EMBER.terracotta} 0, transparent 50%), ` +
    `radial-gradient(at 55% 45%, ${EMBER.flame} 0, transparent 55%), ` +
    `linear-gradient(150deg, ${EMBER.coral}, ${EMBER.blaze} 60%, ${EMBER.rust})`,
  meshDusk:
    `radial-gradient(at 50% 50%, ${DUSK.crimson} 0, transparent 45%), ` +
    `radial-gradient(at 88% 28%, ${DUSK.orchid} 0, transparent 45%), ` +
    `radial-gradient(at 76% 86%, ${DUSK.wine} 0, transparent 50%), ` +
    `radial-gradient(at 14% 18%, ${DUSK.indigo} 0, transparent 50%), ` +
    `radial-gradient(at 10% 82%, ${DUSK.navy} 0, transparent 55%), ` +
    `linear-gradient(120deg, ${DUSK.navy}, ${DUSK.plum} 60%, ${DUSK.orchid})`,
  meshMoss:
    `radial-gradient(at 30% 36%, ${MOSS.bronze} 0, transparent 45%), ` +
    `radial-gradient(at 80% 24%, ${MOSS.sage} 0, transparent 45%), ` +
    `radial-gradient(at 86% 86%, ${MOSS.pine} 0, transparent 50%), ` +
    `radial-gradient(at 14% 84%, ${MOSS.fern} 0, transparent 50%), ` +
    `linear-gradient(140deg, ${MOSS.olive}, ${MOSS.fern} 55%, ${MOSS.pine})`,
  meshPearl:
    `radial-gradient(at 24% 24%, ${PEARL.white} 0, transparent 50%), ` +
    `radial-gradient(at 80% 30%, ${PEARL.blush} 0, transparent 45%), ` +
    `radial-gradient(at 72% 80%, ${PEARL.sage} 0, transparent 50%), ` +
    `radial-gradient(at 20% 82%, ${PEARL.stone} 0, transparent 45%), ` +
    `linear-gradient(150deg, ${PEARL.shell}, ${PEARL.mist} 55%, ${PEARL.sage})`,

  // Film grain: grey fractal noise, blended with `overlay` on top of meshes.
  grain:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",

  // Lavender-to-ember accent, for gradient text and hairline borders.
  iridescent: `linear-gradient(90deg, ${LAVENDER.lilac}, ${LAVENDER.pink} 35%, ${LAVENDER.peach} 65%, ${EMBER.apricot})`,
  // Two layers: surface fill (padding-box) over the accent (border-box).
  // Used through effects.glowBorder.
  glowBorder: {
    default: `linear-gradient(${SURFACE_LIGHT}, ${SURFACE_LIGHT}), linear-gradient(120deg, ${LAVENDER.lilac}, ${LAVENDER.pink} 35%, ${LAVENDER.peach} 65%, ${EMBER.apricot})`,
    [DARK]: `linear-gradient(${SURFACE_DARK}, ${SURFACE_DARK}), linear-gradient(120deg, ${LAVENDER.lilac}, ${LAVENDER.pink} 35%, ${LAVENDER.peach} 65%, ${EMBER.apricot})`,
  },

  // Eased black scrim for text over meshes (ElevenLabs' easing curve).
  scrim:
    'linear-gradient(to top, rgba(0, 0, 0, 0.6) 0%, rgba(0, 0, 0, 0.592) 8.07%, rgba(0, 0, 0, 0.571) 15.54%, rgba(0, 0, 0, 0.538) 22.5%, rgba(0, 0, 0, 0.495) 29.04%, rgba(0, 0, 0, 0.444) 35.26%, rgba(0, 0, 0, 0.389) 41.25%, rgba(0, 0, 0, 0.33) 47.1%, rgba(0, 0, 0, 0.27) 52.9%, rgba(0, 0, 0, 0.211) 58.75%, rgba(0, 0, 0, 0.156) 64.74%, rgba(0, 0, 0, 0.105) 70.96%, rgba(0, 0, 0, 0.062) 77.5%, rgba(0, 0, 0, 0.029) 84.46%, rgba(0, 0, 0, 0.008) 91.93%, rgba(0, 0, 0, 0) 100%)',

  // Grok-style lighting on surfaces.
  spotlight: {
    default: 'radial-gradient(60% 100% at 50% 0%, rgba(10, 10, 10, 0.04) 0%, rgba(10, 10, 10, 0) 80%)',
    [DARK]: 'radial-gradient(60% 100% at 50% 0%, #ffffff1f 0%, #ffffff0a 50%, #ffffff00 80%)',
  },
  sheen: {
    default: 'linear-gradient(180deg, rgba(255, 255, 255, 0.6) 0%, rgba(255, 255, 255, 0) 40%)',
    [DARK]: 'linear-gradient(180deg, #ffffff0a 0%, #ffffff00 40%)',
  },
  // Eased fade into the canvas color, for section edges and scroll fades.
  fadeToBg: {
    default:
      'linear-gradient(180deg, rgba(248, 248, 246, 0) 0%, rgba(248, 248, 246, 0.03) 10%, rgba(248, 248, 246, 0.11) 20%, rgba(248, 248, 246, 0.24) 30%, rgba(248, 248, 246, 0.4) 40%, rgba(248, 248, 246, 0.57) 50%, rgba(248, 248, 246, 0.73) 60%, rgba(248, 248, 246, 0.86) 70%, rgba(248, 248, 246, 0.95) 80%, rgba(248, 248, 246, 1) 100%)',
    [DARK]:
      'linear-gradient(180deg, rgba(10, 10, 10, 0) 0%, rgba(10, 10, 10, 0.03) 10%, rgba(10, 10, 10, 0.11) 20%, rgba(10, 10, 10, 0.24) 30%, rgba(10, 10, 10, 0.4) 40%, rgba(10, 10, 10, 0.57) 50%, rgba(10, 10, 10, 0.73) 60%, rgba(10, 10, 10, 0.86) 70%, rgba(10, 10, 10, 0.95) 80%, rgba(10, 10, 10, 1) 100%)',
  },
});

/* ---------------------------------------------------------------- *
 * Shape and space
 * ---------------------------------------------------------------- */

export const radii = stylex.defineVars({
  none: '0',
  xs: '4px',
  sm: '6px',
  md: '8px',
  lg: '12px',
  xl: '16px',
  xxl: '24px', // app windows, media cards
  xxxl: '28px', // feature cards
  full: '9999px',
});

/** 4px base grid. */
export const space = stylex.defineVars({
  none: '0',
  xxxs: '2px',
  xxs: '4px',
  xs: '8px',
  sm: '12px',
  md: '16px',
  lg: '24px',
  xl: '32px',
  xxl: '48px',
  xxxl: '64px',
  huge: '96px',
  gutter: { default: '24px', '@media (min-width: 640px)': '32px' },
  section: 'clamp(64px, 10vw, 128px)',
});

export const sizes = stylex.defineVars({
  controlSm: '32px', // nav links
  controlMd: '36px', // Grok's default button
  controlLg: '40px', // large buttons, inputs
  containerSm: '640px',
  containerMd: '880px',
  containerLg: '1200px',
});

/* ---------------------------------------------------------------- *
 * Typography
 * ---------------------------------------------------------------- */

export const fonts = stylex.defineVars({
  // --font-geist-* are set by next/font in src/app/layout.tsx
  sans: 'var(--font-geist-sans), ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
  mono: 'var(--font-geist-mono), ui-monospace, SFMono-Regular, Menlo, monospace',
});

export const fontSizes = stylex.defineVars({
  xxs: '0.6875rem', // 11px chips
  xs: '0.75rem',
  label: '0.8125rem', // 13px section labels, kickers
  sm: '0.875rem', // 14px buttons, bubbles
  body: '0.90625rem', // 14.5px card descriptions
  md: '1rem',
  lg: '1.125rem', // 18px lead
  xl: '1.25rem',
  xxl: '1.5rem', // 24px card titles
  // Grok headings, mobile to desktop
  xxxl: 'clamp(1.75rem, 1.5rem + 1vw, 2.125rem)', // 28 → 34px
  huge: 'clamp(2.25rem, 1.6rem + 2.6vw, 3.25rem)', // 36 → 52px
  display: 'clamp(2.75rem, 1.9rem + 3.6vw, 4.25rem)', // 44 → 68px
});

export const fontWeights = stylex.defineVars({
  regular: '400',
  medium: '500',
  display: '525',
  control: '550', // buttons and nav
  semibold: '600',
});

export const lineHeights = stylex.defineVars({
  display: '1.02',
  heading: '1.05',
  tight: '1.15',
  snug: '1.3',
  normal: '1.5',
  relaxed: '1.667', // 18/30 lead
});

export const tracking = stylex.defineVars({
  display: '-0.01em',
  tight: '-0.005em',
  control: '-0.2px',
  normal: '0',
  wide: '0.04em',
  caps: '0.08em',
});

/* ---------------------------------------------------------------- *
 * Depth, blur and motion
 * ---------------------------------------------------------------- */

export const shadows = stylex.defineVars({
  raised: { default: '0 1px 2px rgba(0, 0, 0, 0.04), 0 2px 8px rgba(0, 0, 0, 0.05)', [DARK]: '0 2px 8px #0000002e' },
  // Nested panels (pair with a 1px border)
  panel: '0 1px 2px rgba(0, 0, 0, 0.03), 0 12px 32px -12px rgba(0, 0, 0, 0.12)',
  // App window frame (Grok uses a faint warm shadow)
  window: '0 2px 6px rgba(72, 48, 12, 0.03), 0 8px 12px rgba(72, 48, 12, 0.03)',
  menu: { default: '0 2px 6px rgba(0, 0, 0, 0.06), 0 8px 12px rgba(0, 0, 0, 0.05)', [DARK]: '0 2px 6px #0000004d, 0 8px 12px #00000040' },
  // Grok card ring
  diffuse: { default: '0 0 0 1px #e9e9e7, 0 1px 2px rgba(0, 0, 0, 0.03)', [DARK]: '0 0 0 1px #ffffff16, 0 12px 32px #00000040' },
  glow: `0 0 24px -6px ${LAVENDER.pink}66, 0 0 44px -10px ${EMBER.apricot}55`,
  focus: { default: '0 0 0 3px rgba(47, 111, 237, 0.2)', [DARK]: '0 0 0 3px rgba(100, 181, 255, 0.25)' },
  focusDanger: { default: '0 0 0 3px rgba(207, 45, 86, 0.18)', [DARK]: '0 0 0 3px rgba(252, 107, 131, 0.22)' },
  // Hairline inner ring for orbs and media.
  ring: { default: 'inset 0 0 0 1px rgba(10, 10, 10, 0.08)', [DARK]: 'inset 0 0 0 1px #ffffff1f' },
});

export const blurs = stylex.defineVars({
  chrome: 'blur(12px)',
  glass: 'blur(28px) saturate(165%)',
  glassHeavy: 'blur(80px) saturate(180%)',
  glow: 'blur(72px)',
  halo: 'blur(28px)',
});

export const motion = stylex.defineVars({
  durationFast: '140ms',
  durationBase: '240ms',
  durationSlow: '600ms',
  durationAmbient: '24s',
  // Grok interaction curve
  easeOut: 'cubic-bezier(0.25, 1, 0.5, 1)',
  // ElevenLabs intro curve
  easeEmphasized: 'cubic-bezier(0.16, 1, 0.3, 1)',
  easeInOut: 'cubic-bezier(0.65, 0, 0.35, 1)',
});

/* ---------------------------------------------------------------- *
 * Media queries
 *
 * CSS custom properties can't be used inside @media, so these are
 * compile-time constants (defineConsts) rather than defineVars.
 * ---------------------------------------------------------------- */

export const media = stylex.defineConsts({
  sm: '@media (min-width: 640px)',
  md: '@media (min-width: 768px)',
  lg: '@media (min-width: 1024px)',
  reducedMotion: '@media (prefers-reduced-motion: reduce)',
  hover: '@media (hover: hover)',
});
