import type { HTMLAttributes, ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { colors, fontSizes, fontWeights, radii } from '@/styles/tokens.stylex';

export type TagProps = Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'> & {
  xstyle?: stylex.StyleXStyles;
  children: ReactNode;
};

/** Grok metadata chip: 11px grey text in a 1px, 6px-radius outline. */
export function Tag({ xstyle, children, ...rest }: TagProps) {
  return (
    <span {...rest} {...stylex.props(styles.base, xstyle)}>
      {children}
    </span>
  );
}

const styles = stylex.create({
  base: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    minHeight: '20px',
    paddingBlock: '1px',
    paddingInline: '6px',
    fontSize: fontSizes.xxs,
    fontWeight: fontWeights.medium,
    lineHeight: '16px',
    whiteSpace: 'nowrap',
    color: colors.textSecondary,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.sm,
  },
});
