import type { HTMLAttributes, ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { colors, fontSizes, fontWeights, gradients, radii, space, tracking } from '@/styles/tokens.stylex';
import { effects } from '@/styles/effects';

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'glow';

export type BadgeProps = Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'> & {
  tone?: BadgeTone;
  /** Leading status dot. */
  dot?: boolean;
  xstyle?: stylex.StyleXStyles;
  children: ReactNode;
};

export function Badge({ tone = 'neutral', dot = false, xstyle, children, ...rest }: BadgeProps) {
  return (
    <span {...rest} {...stylex.props(styles.base, toneStyles[tone], tone === 'glow' && effects.glowBorder, xstyle)}>
      {dot ? <span aria-hidden {...stylex.props(styles.dot, dotStyles[tone])} /> : null}
      {children}
    </span>
  );
}

const styles = stylex.create({
  base: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.xs,
    height: '24px',
    paddingInline: space.sm,
    fontSize: fontSizes.xs,
    fontWeight: fontWeights.medium,
    letterSpacing: tracking.normal,
    lineHeight: 1,
    whiteSpace: 'nowrap',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'transparent',
    borderRadius: radii.full,
  },
  dot: {
    width: '6px',
    height: '6px',
    flexShrink: 0,
    borderRadius: radii.full,
  },
});

const toneStyles = stylex.create({
  neutral: {
    color: colors.textSecondary,
    backgroundColor: colors.fill,
    borderColor: colors.border,
  },
  accent: {
    color: colors.accent,
    backgroundColor: colors.accentSubtle,
  },
  success: {
    color: colors.success,
    backgroundColor: colors.successSubtle,
  },
  warning: {
    color: colors.warning,
    backgroundColor: colors.warningSubtle,
  },
  danger: {
    color: colors.danger,
    backgroundColor: colors.dangerSubtle,
  },
  glow: {
    color: colors.text,
  },
});

const dotStyles = stylex.create({
  neutral: { backgroundColor: colors.textTertiary },
  accent: { backgroundColor: colors.accent },
  success: { backgroundColor: colors.success },
  warning: { backgroundColor: colors.warning },
  danger: { backgroundColor: colors.danger },
  glow: { backgroundImage: gradients.iridescent },
});
