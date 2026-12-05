import type { InputHTMLAttributes, ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { colors, fontSizes, motion, radii, shadows, space } from '@/styles/tokens.stylex';

type NativeCheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'style' | 'type'>;

export type CheckboxProps = NativeCheckboxProps & {
  label: ReactNode;
  hint?: ReactNode;
  xstyle?: stylex.StyleXStyles;
};

/**
 * A real checkbox (keyboard, forms and screen readers work as usual) drawn
 * with the tokens: a solid emphasis square when checked. The whole label is
 * clickable.
 */
export function Checkbox({ label, hint, xstyle, disabled, ...inputProps }: CheckboxProps) {
  return (
    <label {...stylex.props(styles.root, disabled && styles.disabled, xstyle)}>
      <span {...stylex.props(styles.box)}>
        <input type="checkbox" disabled={disabled} {...inputProps} {...stylex.props(styles.input, stylex.defaultMarker())} />
        <svg viewBox="0 0 16 16" aria-hidden="true" {...stylex.props(styles.mark)}>
          <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span {...stylex.props(styles.text)}>
        <span>{label}</span>
        {hint ? <span {...stylex.props(styles.hint)}>{hint}</span> : null}
      </span>
    </label>
  );
}

const SIZE = '18px';

const styles = stylex.create({
  root: {
    display: 'inline-flex',
    alignItems: 'flex-start',
    gap: space.xs,
    fontSize: fontSizes.sm,
    lineHeight: SIZE,
    color: colors.text,
    cursor: 'pointer',
  },
  disabled: {
    opacity: 0.5,
    cursor: 'not-allowed',
  },
  box: {
    position: 'relative',
    display: 'inline-flex',
    flexShrink: 0,
    width: SIZE,
    height: SIZE,
  },
  input: {
    appearance: 'none',
    margin: 0,
    width: '100%',
    height: '100%',
    backgroundColor: {
      default: colors.fill,
      ':hover': colors.fillHover,
      // Ticked + hover goes grey: a clear preview that clicking unticks it.
      ':checked': colors.emphasis,
      ':checked:hover': colors.textSecondary,
    },
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: {
      // textSecondary keeps the empty box at 3:1 against cards (WCAG non-text contrast).
      default: colors.textSecondary,
      ':hover': colors.text,
      ':checked': colors.emphasis,
      ':checked:hover': colors.textSecondary,
    },
    borderRadius: radii.xs,
    boxShadow: { default: 'none', ':focus-visible': shadows.focus },
    outlineStyle: 'none',
    cursor: 'inherit',
    // :hover is emitted after :disabled, so opt disabled boxes out of hover.
    pointerEvents: { default: null, ':disabled': 'none' },
    transitionProperty: 'background-color, border-color, box-shadow',
    transitionDuration: motion.durationFast,
    transitionTimingFunction: motion.easeOut,
  },
  // Drawn over the box; shown when the input before it is checked.
  mark: {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    color: colors.textInverse,
    pointerEvents: 'none',
    opacity: { default: 0, [stylex.when.siblingBefore(':checked')]: 1 },
    transform: { default: 'scale(0.6)', [stylex.when.siblingBefore(':checked')]: 'scale(1)' },
    transitionProperty: 'opacity, transform',
    transitionDuration: motion.durationFast,
    transitionTimingFunction: motion.easeOut,
  },
  text: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xxxs,
  },
  hint: {
    fontSize: fontSizes.xs,
    color: colors.textTertiary,
  },
});
