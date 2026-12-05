import type { HTMLAttributes, ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  colors,
  fonts,
  fontSizes,
  fontWeights,
  gradients,
  lineHeights,
  radii,
  space,
  tracking,
} from '@/styles/tokens.stylex';

type TextElementProps = Omit<HTMLAttributes<HTMLElement>, 'className' | 'style'> & {
  xstyle?: stylex.StyleXStyles;
  children: ReactNode;
};

/* ------------------------------------------------------------------ */
/* Heading                                                             */
/* ------------------------------------------------------------------ */

export type HeadingSize = 'display' | 'xxl' | 'xl' | 'lg' | 'md' | 'sm';
type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

const DEFAULT_SIZE: Record<HeadingLevel, HeadingSize> = {
  1: 'xxl',
  2: 'xl',
  3: 'lg',
  4: 'md',
  5: 'sm',
  6: 'sm',
};

export type HeadingProps = TextElementProps & {
  /** Semantic level (h1–h6). Visual size is independent: see `size`. */
  level?: HeadingLevel;
  size?: HeadingSize;
};

export function Heading({ level = 2, size, xstyle, children, ...rest }: HeadingProps) {
  const Tag = `h${level}` as const;
  return (
    <Tag {...rest} {...stylex.props(headingStyles.base, headingSizes[size ?? DEFAULT_SIZE[level]], xstyle)}>
      {children}
    </Tag>
  );
}

const headingStyles = stylex.create({
  base: {
    color: colors.textStrong,
    textWrap: 'balance',
  },
});

const headingSizes = stylex.create({
  display: {
    fontSize: fontSizes.display,
    fontWeight: fontWeights.display,
    lineHeight: lineHeights.display,
    letterSpacing: tracking.display,
  },
  // Grok section heading, 36 → 52px
  xxl: {
    fontSize: fontSizes.huge,
    fontWeight: fontWeights.display,
    lineHeight: lineHeights.heading,
    letterSpacing: tracking.display,
  },
  // Grok sub-section heading, 28 → 34px
  xl: {
    fontSize: fontSizes.xxxl,
    fontWeight: fontWeights.display,
    lineHeight: lineHeights.tight,
    letterSpacing: tracking.display,
  },
  // Grok card title, 24px
  lg: {
    fontSize: fontSizes.xxl,
    fontWeight: fontWeights.medium,
    lineHeight: lineHeights.tight,
    letterSpacing: tracking.tight,
  },
  md: {
    fontSize: fontSizes.xl,
    fontWeight: fontWeights.medium,
    lineHeight: lineHeights.snug,
    letterSpacing: tracking.tight,
  },
  sm: {
    fontSize: fontSizes.lg,
    fontWeight: fontWeights.medium,
    lineHeight: lineHeights.snug,
    letterSpacing: tracking.tight,
  },
});

/* ------------------------------------------------------------------ */
/* Text                                                                */
/* ------------------------------------------------------------------ */

export type TextSize = 'lg' | 'md' | 'body' | 'sm' | 'xs';
export type TextTone = 'strong' | 'primary' | 'body' | 'secondary' | 'tertiary' | 'accent' | 'success' | 'danger';

export type TextProps = TextElementProps & {
  as?: 'p' | 'span' | 'div' | 'small' | 'strong' | 'label';
  size?: TextSize;
  tone?: TextTone;
  weight?: 'regular' | 'medium';
  mono?: boolean;
};

export function Text({
  as: Tag = 'p',
  size = 'md',
  tone = 'primary',
  weight = 'regular',
  mono = false,
  xstyle,
  children,
  ...rest
}: TextProps) {
  return (
    <Tag
      {...rest}
      {...stylex.props(
        textSizes[size],
        textTones[tone],
        weight === 'medium' && textStyles.medium,
        mono && textStyles.mono,
        xstyle,
      )}
    >
      {children}
    </Tag>
  );
}

const textSizes = stylex.create({
  lg: { fontSize: fontSizes.lg, lineHeight: lineHeights.relaxed },
  md: { fontSize: fontSizes.md, lineHeight: lineHeights.normal },
  // Grok card description: 14.5px / 1.5
  body: { fontSize: fontSizes.body, lineHeight: lineHeights.normal },
  sm: { fontSize: fontSizes.sm, lineHeight: lineHeights.normal },
  xs: { fontSize: fontSizes.xs, lineHeight: lineHeights.normal },
});

const textTones = stylex.create({
  strong: { color: colors.textStrong },
  primary: { color: colors.text },
  body: { color: colors.textBody },
  secondary: { color: colors.textSecondary },
  tertiary: { color: colors.textTertiary },
  accent: { color: colors.accent },
  success: { color: colors.success },
  danger: { color: colors.danger },
});

const textStyles = stylex.create({
  medium: { fontWeight: fontWeights.medium },
  mono: { fontFamily: fonts.mono, letterSpacing: tracking.normal },
});

/* ------------------------------------------------------------------ */
/* Eyebrow, GradientText, Code                                         */
/* ------------------------------------------------------------------ */

/** Grok section label: small grey text above a section heading. */
export function Eyebrow({ xstyle, children, ...rest }: TextElementProps) {
  return (
    <p {...rest} {...stylex.props(accentStyles.eyebrow, xstyle)}>
      {children}
    </p>
  );
}

/** Grok hero kicker: "GROK BOT | Your newest teammate". */
export function Kicker({ label, xstyle, children, ...rest }: TextElementProps & { label: string }) {
  return (
    <p {...rest} {...stylex.props(accentStyles.kicker, xstyle)}>
      <span {...stylex.props(accentStyles.kickerLabel)}>{label}</span>
      <span {...stylex.props(accentStyles.kickerText)}>{children}</span>
    </p>
  );
}

/**
 * Grok lead paragraph: an opening phrase in white, the rest in grey.
 *   <Lead highlight="Bots work with your entire team,">know your business…</Lead>
 */
export function Lead({ highlight, xstyle, children, ...rest }: TextElementProps & { highlight?: ReactNode }) {
  return (
    <p {...rest} {...stylex.props(accentStyles.lead, xstyle)}>
      {highlight ? (
        <>
          <span {...stylex.props(accentStyles.leadHighlight)}>{highlight}</span>{' '}
        </>
      ) : null}
      <span {...stylex.props(accentStyles.leadRest)}>{children}</span>
    </p>
  );
}

/** Inline text filled with the lavender-to-ember accent. Use sparingly: one phrase per view. */
export function GradientText({ xstyle, children, ...rest }: TextElementProps) {
  return (
    <span {...rest} {...stylex.props(accentStyles.gradient, xstyle)}>
      {children}
    </span>
  );
}

export function Code({ xstyle, children, ...rest }: TextElementProps) {
  return (
    <code {...rest} {...stylex.props(accentStyles.code, xstyle)}>
      {children}
    </code>
  );
}

const accentStyles = stylex.create({
  eyebrow: {
    fontSize: fontSizes.label,
    fontWeight: fontWeights.medium,
    lineHeight: '20px',
    color: colors.textSecondary,
  },
  kicker: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    rowGap: space.sm,
    columnGap: space.xs,
    fontSize: fontSizes.label,
    lineHeight: '19.5px',
    color: colors.textSecondary,
  },
  kickerLabel: {
    fontWeight: fontWeights.semibold,
    letterSpacing: tracking.wide,
    textTransform: 'uppercase',
    color: colors.textStrong,
  },
  kickerText: {
    marginInlineStart: space.xs,
    paddingInlineStart: space.md,
    borderInlineStartWidth: '1px',
    borderInlineStartStyle: 'solid',
    borderInlineStartColor: colors.border,
  },
  lead: {
    fontSize: fontSizes.lg,
    lineHeight: '30px',
    textWrap: 'pretty',
  },
  leadHighlight: {
    fontWeight: fontWeights.regular,
    color: colors.textStrong,
  },
  leadRest: {
    color: colors.textSecondary,
  },
  gradient: {
    backgroundImage: gradients.iridescent,
    backgroundClip: 'text',
    color: 'transparent',
  },
  code: {
    fontFamily: fonts.mono,
    fontSize: '0.875em',
    paddingBlock: space.xxxs,
    paddingInline: space.xxs,
    color: colors.text,
    backgroundColor: colors.fill,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.borderSubtle,
    borderRadius: radii.xs,
  },
});
