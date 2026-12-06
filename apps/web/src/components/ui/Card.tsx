import type { HTMLAttributes, ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { blurs, colors, media, motion, radii, shadows, space } from '@/styles/tokens.stylex';
import { effects } from '@/styles/effects';

export type CardVariant = 'solid' | 'panel' | 'glass' | 'outline' | 'glow';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

export type CardProps = Omit<HTMLAttributes<HTMLElement>, 'className' | 'style'> & {
  as?: 'div' | 'section' | 'article' | 'aside' | 'main' | 'li' | 'header' | 'footer';
  variant?: CardVariant;
  /** Defaults to the variant's own padding. */
  padding?: CardPadding;
  /** Brightens the border on hover. */
  interactive?: boolean;
  xstyle?: stylex.StyleXStyles;
  children?: ReactNode;
};

const DEFAULT_PADDING: Record<CardVariant, CardPadding> = {
  solid: 'lg',
  panel: 'sm',
  glass: 'md',
  outline: 'lg',
  glow: 'lg',
};

/**
 * Surface container (values measured on grok.com/product/bot).
 *
 * - solid: Grok feature card, #181716, 28px radius, no border
 * - panel: nested inside a card, #201f1d, 12px radius, 1px border + soft shadow
 * - glass: translucent app-window shell, 24px radius, blurred
 * - outline: 28px, border only
 * - glow: 28px, ElevenLabs gradient hairline with a soft halo
 */
export function Card({
  as: Component = 'div',
  variant = 'solid',
  padding,
  interactive = false,
  xstyle,
  children,
  ...rest
}: CardProps) {
  return (
    <Component
      {...rest}
      {...stylex.props(
        styles.base,
        variantStyles[variant],
        variant === 'glow' && effects.glowBorder,
        paddingStyles[padding ?? DEFAULT_PADDING[variant]],
        interactive && styles.interactive,
        xstyle,
      )}
    >
      {children}
    </Component>
  );
}

const styles = stylex.create({
  base: {
    position: 'relative',
    color: colors.text,
    // Always a 1px border so variants switch only its color (no layout shift).
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'transparent',
  },
  interactive: {
    borderColor: { default: colors.border, ':hover': colors.borderStrong },
    transitionProperty: 'border-color, background-color, box-shadow',
    transitionDuration: motion.durationBase,
    transitionTimingFunction: motion.easeOut,
  },
});

const variantStyles = stylex.create({
  solid: {
    backgroundColor: colors.surface,
    borderRadius: radii.xxxl,
  },
  panel: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderRadius: radii.lg,
    boxShadow: shadows.panel,
  },
  glass: {
    backgroundColor: colors.surfaceGlass,
    backdropFilter: blurs.glass,
    borderRadius: radii.xxl,
  },
  outline: {
    backgroundColor: 'transparent',
    borderColor: colors.border,
    borderRadius: radii.xxxl,
  },
  glow: {
    borderRadius: radii.xxxl,
    boxShadow: shadows.glow,
  },
});

const paddingStyles = stylex.create({
  none: { padding: space.none },
  // Grok panel: 12px 14px
  sm: { paddingBlock: space.sm, paddingInline: '14px' },
  md: { padding: space.lg },
  // Grok card: 24px on phones, 28px from sm up
  lg: { padding: { default: space.lg, [media.sm]: '28px' } },
});
