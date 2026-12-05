import * as stylex from '@stylexjs/stylex';
import { blurs, media, motion } from '@/styles/tokens.stylex';
import { effects, meshes, type MeshPalette } from '@/styles/effects';

export type GlowPlacement = 'top' | 'center' | 'bottom' | 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';
export type GlowIntensity = 'subtle' | 'medium' | 'vivid';

export type AmbientGlowProps = {
  palette?: MeshPalette;
  placement?: GlowPlacement;
  intensity?: GlowIntensity;
  /** Film grain over the light. Overlay blending leaves the black canvas untouched. */
  grain?: boolean;
  /** Slow drift. Always off when the user prefers reduced motion. */
  animated?: boolean;
  xstyle?: stylex.StyleXStyles;
};

/**
 * Background light: a large, blurred field of ElevenLabs mesh gradient with
 * film grain, glowing out of Grok's black.
 *
 * Fills its nearest positioned ancestor and clips itself, so the parent only
 * needs `position: relative`. Give sibling content `position: relative` so it
 * paints above. Stack several with different palettes and placements.
 */
export function AmbientGlow({
  palette = 'lavender',
  placement = 'top',
  intensity = 'medium',
  grain = true,
  animated = true,
  xstyle,
}: AmbientGlowProps) {
  return (
    <div aria-hidden {...stylex.props(styles.root, xstyle)}>
      <span
        {...stylex.props(
          styles.field,
          meshes[palette],
          placementStyles[placement],
          intensityStyles[intensity],
          animated && styles.animated,
        )}
      />
      {grain ? <span {...stylex.props(effects.grain)} /> : null}
    </div>
  );
}

const drift = stylex.keyframes({
  '0%': { transform: 'translate3d(0, 0, 0) rotate(0deg) scale(1)' },
  '50%': { transform: 'translate3d(3%, -2%, 0) rotate(6deg) scale(1.06)' },
  '100%': { transform: 'translate3d(-2%, 2%, 0) rotate(-4deg) scale(0.97)' },
});

const styles = stylex.create({
  root: {
    position: 'absolute',
    inset: 0,
    overflow: 'hidden',
    // No `isolation` here: the grain must blend with the page behind it, so
    // that overlay keeps the black canvas black and only textures the light.
    pointerEvents: 'none',
    userSelect: 'none',
  },
  field: {
    position: 'absolute',
    // Phones: a narrower field hugging the edge. Larger screens: a wide wash.
    width: { default: '120%', [media.md]: 'max(70%, 480px)' },
    height: { default: '50%', [media.md]: 'max(85%, 420px)' },
    borderRadius: '50%',
    filter: blurs.glow,
    willChange: 'transform',
  },
  animated: {
    animationName: { default: drift, [media.reducedMotion]: 'none' },
    animationDuration: motion.durationAmbient,
    animationTimingFunction: motion.easeInOut,
    animationIterationCount: 'infinite',
    animationDirection: 'alternate',
  },
});

// Absolutely positioned with both insets + auto margins to center, so the
// drift animation can own `transform`.
const placementStyles = stylex.create({
  top: { top: { default: '-25%', [media.md]: '-55%' }, left: '-100%', right: '-100%', marginInline: 'auto' },
  center: { top: 0, bottom: 0, left: '-100%', right: '-100%', margin: 'auto' },
  bottom: { bottom: { default: '-25%', [media.md]: '-55%' }, left: '-100%', right: '-100%', marginInline: 'auto' },
  topLeft: { top: { default: '-20%', [media.md]: '-45%' }, left: { default: '-60%', [media.md]: '-30%' } },
  topRight: { top: { default: '-20%', [media.md]: '-45%' }, right: { default: '-60%', [media.md]: '-30%' } },
  bottomLeft: { bottom: { default: '-20%', [media.md]: '-45%' }, left: { default: '-60%', [media.md]: '-30%' } },
  bottomRight: { bottom: { default: '-20%', [media.md]: '-45%' }, right: { default: '-60%', [media.md]: '-30%' } },
});

const intensityStyles = stylex.create({
  subtle: { opacity: 0.3 },
  medium: { opacity: 0.5 },
  vivid: { opacity: 0.75 },
});
