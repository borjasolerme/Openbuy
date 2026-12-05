import type { HTMLAttributes, ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { colors, gradients, radii, space } from '@/styles/tokens.stylex';
import { effects, meshes, type MeshPalette } from '@/styles/effects';

export type GradientPanelProps = Omit<HTMLAttributes<HTMLElement>, 'className' | 'style'> & {
  as?: 'div' | 'section' | 'article' | 'li';
  palette?: MeshPalette;
  height?: 'sm' | 'md' | 'lg';
  xstyle?: stylex.StyleXStyles;
  children?: ReactNode;
};

/**
 * Feature panel washed in a grainy mesh gradient, with content anchored to
 * the bottom over an eased scrim (like ElevenLabs' product cards).
 */
export function GradientPanel({
  as: Component = 'div',
  palette = 'ember',
  height = 'md',
  xstyle,
  children,
  ...rest
}: GradientPanelProps) {
  return (
    <Component {...rest} {...stylex.props(styles.root, heightStyles[height], xstyle)}>
      <span aria-hidden {...stylex.props(styles.layer, meshes[palette])} />
      <span aria-hidden {...stylex.props(effects.grain)} />
      <span aria-hidden {...stylex.props(styles.layer, styles.scrim)} />
      <div {...stylex.props(styles.content)}>{children}</div>
    </Component>
  );
}

const styles = stylex.create({
  root: {
    position: 'relative',
    isolation: 'isolate',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'flex-end',
    padding: space.lg,
    color: colors.text,
    backgroundColor: colors.surface,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.xl,
  },
  layer: {
    position: 'absolute',
    inset: 0,
    pointerEvents: 'none',
  },
  scrim: {
    backgroundImage: gradients.scrim,
  },
  content: {
    position: 'relative',
  },
});

const heightStyles = stylex.create({
  sm: { minHeight: '180px' },
  md: { minHeight: '260px' },
  lg: { minHeight: '360px' },
});
