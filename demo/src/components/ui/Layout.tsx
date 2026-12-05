import type { HTMLAttributes, ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { colors, sizes, space } from '@/styles/tokens.stylex';

type BoxProps = Omit<HTMLAttributes<HTMLElement>, 'className' | 'style'> & {
  xstyle?: stylex.StyleXStyles;
  children?: ReactNode;
};

/* ------------------------------------------------------------------ */
/* Container                                                           */
/* ------------------------------------------------------------------ */

export type ContainerProps = BoxProps & {
  as?: 'div' | 'section' | 'main' | 'header' | 'footer' | 'nav';
  size?: 'sm' | 'md' | 'lg';
};

/** Centered, max-width column with responsive side gutters. */
export function Container({ as: Tag = 'div', size = 'lg', xstyle, children, ...rest }: ContainerProps) {
  return (
    <Tag {...rest} {...stylex.props(containerStyles.base, containerSizes[size], xstyle)}>
      {children}
    </Tag>
  );
}

const containerStyles = stylex.create({
  base: {
    width: '100%',
    marginInline: 'auto',
    paddingInline: space.gutter,
  },
});

const containerSizes = stylex.create({
  sm: { maxWidth: sizes.containerSm },
  md: { maxWidth: sizes.containerMd },
  lg: { maxWidth: sizes.containerLg },
});

/* ------------------------------------------------------------------ */
/* Stack                                                               */
/* ------------------------------------------------------------------ */

export type SpaceKey = 'none' | 'xxs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl' | 'xxxl';

export type StackProps = BoxProps & {
  as?: 'div' | 'section' | 'ul' | 'ol' | 'nav' | 'header' | 'footer' | 'form';
  direction?: 'column' | 'row';
  gap?: SpaceKey;
  align?: 'start' | 'center' | 'end' | 'stretch' | 'baseline';
  justify?: 'start' | 'center' | 'end' | 'between';
  wrap?: boolean;
};

/** Flexbox one-liner. Gaps come from the spacing scale. */
export function Stack({
  as: Tag = 'div',
  direction = 'column',
  gap = 'md',
  align,
  justify,
  wrap = false,
  xstyle,
  children,
  ...rest
}: StackProps) {
  return (
    <Tag
      {...rest}
      {...stylex.props(
        stackStyles.base,
        direction === 'row' && stackStyles.row,
        wrap && stackStyles.wrap,
        gapStyles[gap],
        align && alignStyles[align],
        justify && justifyStyles[justify],
        xstyle,
      )}
    >
      {children}
    </Tag>
  );
}

const stackStyles = stylex.create({
  base: { display: 'flex', flexDirection: 'column', minWidth: 0 },
  row: { flexDirection: 'row' },
  wrap: { flexWrap: 'wrap' },
});

const gapStyles = stylex.create({
  none: { gap: space.none },
  xxs: { gap: space.xxs },
  xs: { gap: space.xs },
  sm: { gap: space.sm },
  md: { gap: space.md },
  lg: { gap: space.lg },
  xl: { gap: space.xl },
  xxl: { gap: space.xxl },
  xxxl: { gap: space.xxxl },
});

const alignStyles = stylex.create({
  start: { alignItems: 'flex-start' },
  center: { alignItems: 'center' },
  end: { alignItems: 'flex-end' },
  stretch: { alignItems: 'stretch' },
  baseline: { alignItems: 'baseline' },
});

const justifyStyles = stylex.create({
  start: { justifyContent: 'flex-start' },
  center: { justifyContent: 'center' },
  end: { justifyContent: 'flex-end' },
  between: { justifyContent: 'space-between' },
});

/* ------------------------------------------------------------------ */
/* Divider                                                             */
/* ------------------------------------------------------------------ */

export function Divider({ xstyle }: { xstyle?: stylex.StyleXStyles }) {
  return <hr {...stylex.props(dividerStyles.base, xstyle)} />;
}

const dividerStyles = stylex.create({
  base: {
    width: '100%',
    height: 0,
    borderWidth: 0,
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: colors.border,
  },
});

/* ------------------------------------------------------------------ */
/* Rule                                                                */
/* ------------------------------------------------------------------ */

/** Grok section rule: a full-width hairline with a short white tick at the start. */
export function Rule({ xstyle }: { xstyle?: stylex.StyleXStyles }) {
  return (
    <div role="separator" {...stylex.props(ruleStyles.base, xstyle)}>
      <span {...stylex.props(ruleStyles.tick)} />
    </div>
  );
}

const ruleStyles = stylex.create({
  base: {
    position: 'relative',
    width: '100%',
    height: 0,
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: colors.border,
  },
  tick: {
    position: 'absolute',
    insetInlineStart: 0,
    top: '-1px',
    width: '8px',
    height: '1px',
    backgroundColor: colors.textStrong,
  },
});
