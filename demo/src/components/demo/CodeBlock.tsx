import * as stylex from '@stylexjs/stylex';
import { colors, fonts, fontSizes, radii, space } from '@/styles/tokens.stylex';

/** A block of code, scrollable when it is wider than its container. */
export function CodeBlock({ children, label }: { children: string; label?: string }) {
  return (
    <pre aria-label={label} tabIndex={0} {...stylex.props(styles.pre)}>
      <code>{children}</code>
    </pre>
  );
}

const styles = stylex.create({
  pre: {
    margin: 0,
    paddingBlock: space.md,
    paddingInline: space.lg,
    overflowX: 'auto',
    fontFamily: fonts.mono,
    fontSize: fontSizes.label,
    lineHeight: 1.7,
    color: colors.text,
    backgroundColor: colors.surfaceRaised,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.lg,
  },
});
