import type { ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { blurs, media, radii, shadows } from '@/styles/tokens.stylex';
import { effects, meshes, type MeshPalette } from '@/styles/effects';

export type OrbSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export type OrbProps = {
  palette?: MeshPalette;
  size?: OrbSize;
  /** Blurred copy of the mesh behind the orb: it lights up the dark canvas. */
  halo?: boolean;
  /** Slowly turns the mesh inside the orb. Off when reduced motion is preferred. */
  animated?: boolean;
  /** Content centered on top of the orb (an icon, a play button…). */
  children?: ReactNode;
  xstyle?: stylex.StyleXStyles;
};

/**
 * ElevenLabs-style orb: a circle of painterly mesh gradient with film grain
 * and a hairline inner ring. Decorative by default (aria-hidden) unless it
 * has children.
 */
export function Orb({ palette = 'lavender', size = 'md', halo = false, animated = false, children, xstyle }: OrbProps) {
  return (
    <div aria-hidden={children ? undefined : true} {...stylex.props(styles.root, sizeStyles[size], xstyle)}>
      {halo ? <span {...stylex.props(styles.halo, meshes[palette])} /> : null}
      <span {...stylex.props(styles.body)}>
        <span {...stylex.props(styles.mesh, meshes[palette], animated && styles.spin)} />
        <span {...stylex.props(effects.grain)} />
      </span>
      <span {...stylex.props(styles.ring)} />
      {children ? <span {...stylex.props(styles.content)}>{children}</span> : null}
    </div>
  );
}

const spin = stylex.keyframes({
  from: { transform: 'rotate(0deg) scale(1)' },
  '50%': { transform: 'rotate(180deg) scale(1.08)' },
  to: { transform: 'rotate(360deg) scale(1)' },
});

const styles = stylex.create({
  root: {
    position: 'relative',
    flexShrink: 0,
    isolation: 'isolate',
    borderRadius: radii.full,
  },
  halo: {
    position: 'absolute',
    inset: '-10%',
    zIndex: -1,
    borderRadius: radii.full,
    filter: blurs.halo,
    opacity: 0.55,
  },
  body: {
    position: 'absolute',
    inset: 0,
    overflow: 'hidden',
    borderRadius: radii.full,
    isolation: 'isolate',
  },
  mesh: {
    position: 'absolute',
    // Oversized so the corners never show while it rotates.
    inset: '-25%',
  },
  spin: {
    animationName: { default: spin, [media.reducedMotion]: 'none' },
    animationDuration: '40s',
    animationTimingFunction: 'linear',
    animationIterationCount: 'infinite',
  },
  ring: {
    position: 'absolute',
    inset: 0,
    borderRadius: radii.full,
    boxShadow: shadows.ring,
    pointerEvents: 'none',
  },
  content: {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

const sizeStyles = stylex.create({
  xs: { width: '24px', height: '24px' },
  sm: { width: '64px', height: '64px' },
  md: { width: '120px', height: '120px' },
  lg: { width: '200px', height: '200px' },
  xl: { width: '256px', height: '256px' },
});
