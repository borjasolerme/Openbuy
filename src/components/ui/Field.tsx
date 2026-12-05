import type { InputHTMLAttributes } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  colors,
  fontSizes,
  fontWeights,
  motion,
  radii,
  shadows,
  sizes,
  space,
} from '@/styles/tokens.stylex';

type NativeInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'style'>;

export type InputProps = NativeInputProps & {
  invalid?: boolean;
  xstyle?: stylex.StyleXStyles;
};

export function Input({ invalid = false, xstyle, ...rest }: InputProps) {
  return (
    <input
      aria-invalid={invalid || undefined}
      {...rest}
      {...stylex.props(inputStyles.base, invalid && inputStyles.invalid, xstyle)}
    />
  );
}

export type FieldProps = NativeInputProps & {
  label: string;
  hint?: string;
  error?: string;
  xstyle?: stylex.StyleXStyles;
};

/** Label + input + hint or error message, wired up for assistive tech. */
export function Field({ label, hint, error, id, name, xstyle, ...inputProps }: FieldProps) {
  const inputId = id ?? (name ? `field-${name}` : undefined);
  const messageId = inputId ? `${inputId}-message` : undefined;
  const message = error ?? hint;

  return (
    <div {...stylex.props(fieldStyles.root, xstyle)}>
      <label htmlFor={inputId} {...stylex.props(fieldStyles.label)}>
        {label}
      </label>
      <Input
        id={inputId}
        name={name}
        invalid={Boolean(error)}
        aria-describedby={message ? messageId : undefined}
        {...inputProps}
      />
      {message ? (
        <p id={messageId} {...stylex.props(fieldStyles.message, Boolean(error) && fieldStyles.error)}>
          {message}
        </p>
      ) : null}
    </div>
  );
}

const inputStyles = stylex.create({
  base: {
    width: '100%',
    height: sizes.controlLg,
    paddingInline: space.sm,
    // 16px keeps iOS Safari from zooming on focus
    fontSize: fontSizes.md,
    color: colors.text,
    backgroundColor: {
      default: colors.fill,
      ':hover': colors.fillHover,
      ':focus': colors.bg,
    },
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: {
      default: colors.border,
      ':hover': colors.borderStrong,
      ':focus': colors.borderFocus,
    },
    borderRadius: radii.lg,
    boxShadow: { default: 'none', ':focus': shadows.focus },
    outlineStyle: 'none',
    opacity: { default: 1, ':disabled': 0.5 },
    // :hover is emitted after :disabled, so opt disabled inputs out of hover.
    pointerEvents: { default: null, ':disabled': 'none' },
    transitionProperty: 'background-color, border-color, box-shadow',
    transitionDuration: motion.durationFast,
    transitionTimingFunction: motion.easeOut,
    '::placeholder': {
      color: colors.textTertiary,
    },
  },
  invalid: {
    borderColor: { default: colors.danger, ':focus': colors.danger },
    boxShadow: { default: 'none', ':focus': shadows.focusDanger },
  },
});

const fieldStyles = stylex.create({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xs,
  },
  label: {
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.medium,
    color: colors.text,
  },
  message: {
    fontSize: fontSizes.xs,
    color: colors.textTertiary,
  },
  error: {
    color: colors.danger,
  },
});
