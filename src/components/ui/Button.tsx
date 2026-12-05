import Link from 'next/link';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  colors,
  fontSizes,
  fontWeights,
  motion,
  radii,
  sizes,
  space,
  tracking,
} from '@/styles/tokens.stylex';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

type OwnProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  xstyle?: stylex.StyleXStyles;
  children: ReactNode;
};

type NativeButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'style' | 'children'>;
type NativeAnchorProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'className' | 'style' | 'children' | 'href'>;

export type ButtonProps =
  | (OwnProps & NativeButtonProps & { href?: undefined })
  | (OwnProps & NativeAnchorProps & { href: string });

/**
 * Pill-shaped action. Pass `href` to render a Next.js <Link> with the same look.
 *
 * - primary: solid white pill, the Grok call to action
 * - secondary: transparent pill with a 12% white ring
 * - ghost: nav-link style, 60% white until hovered
 */
export function Button(props: ButtonProps) {
  if (props.href !== undefined) {
    const { variant = 'primary', size = 'md', fullWidth = false, xstyle, children, ...anchorProps } = props;
    return (
      <Link {...anchorProps} {...buttonStyles(variant, size, fullWidth, xstyle)}>
        {children}
      </Link>
    );
  }

  const { variant = 'primary', size = 'md', fullWidth = false, xstyle, children, type = 'button', ...buttonProps } = props;
  return (
    <button
      type={type}
      {...buttonProps}
      {...buttonStyles(variant, size, fullWidth, xstyle)}
    >
      {children}
    </button>
  );
}

function buttonStyles(
  variant: ButtonVariant,
  size: ButtonSize,
  fullWidth: boolean,
  xstyle: stylex.StyleXStyles | undefined,
) {
  return stylex.props(
    styles.base,
    sizeStyles[size],
    variantStyles[variant],
    fullWidth && styles.fullWidth,
    xstyle,
  );
}

const styles = stylex.create({
  base: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    flexShrink: 0,
    whiteSpace: 'nowrap',
    userSelect: 'none',
    textDecoration: 'none',
    fontFamily: 'inherit',
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.control,
    lineHeight: 1.4,
    letterSpacing: tracking.control,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'transparent',
    borderRadius: radii.full,
    cursor: 'pointer',
    opacity: { default: 1, ':disabled': 0.45 },
    // StyleX emits :hover after :disabled, so disabled buttons opt out of
    // pointer events entirely instead of overriding every hover color.
    pointerEvents: { default: null, ':disabled': 'none' },
    transform: { default: null, ':active': 'scale(0.98)' },
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: colors.focusRing,
    transitionProperty: 'background-color, border-color, color, box-shadow, transform, opacity',
    transitionDuration: motion.durationFast,
    transitionTimingFunction: motion.easeOut,
  },
  fullWidth: {
    width: '100%',
  },
});

const sizeStyles = stylex.create({
  // Grok: nav links 32px / 0 14px, buttons 36px / 0 16px, large 40px.
  sm: {
    height: sizes.controlSm,
    paddingInline: '14px',
  },
  md: {
    height: sizes.controlMd,
    paddingInline: space.md,
  },
  lg: {
    height: sizes.controlLg,
    paddingInline: space.md,
  },
});

const variantStyles = stylex.create({
  primary: {
    color: colors.textInverse,
    backgroundColor: {
      default: colors.emphasis,
      ':hover': colors.emphasisHover,
    },
  },
  // Transparent with a 1px white ring at 12% (Grok "Get a demo").
  secondary: {
    color: colors.textStrong,
    backgroundColor: {
      default: 'transparent',
      ':hover': colors.fill,
      ':active': colors.fillHover,
    },
    borderColor: colors.borderControl,
  },
  // Grok nav link: 60% white, full white on hover.
  ghost: {
    color: {
      default: colors.textNav,
      ':hover': colors.textStrong,
    },
    backgroundColor: {
      default: 'transparent',
      ':hover': colors.fill,
    },
  },
});
