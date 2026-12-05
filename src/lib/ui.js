import * as stylex from '@stylexjs/stylex';
import { colors, radius, space } from '../styles/tokens.stylex.js';
import { h } from './dom.js';

const styles = stylex.create({
  card: {
    width: '100%',
    maxWidth: '400px',
    padding: space.xl,
    backgroundColor: colors.surface,
    backdropFilter: 'blur(14px)',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radius.md,
    boxShadow: '0 12px 40px rgba(0, 0, 0, 0.12)',
  },
  title: {
    margin: 0,
    fontSize: '1.6rem',
    fontWeight: 700,
    lineHeight: 1.2,
  },
  subtitle: {
    marginTop: space.xs,
    marginBottom: space.lg,
    color: colors.muted,
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.md,
  },
  field: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xs,
  },
  label: {
    fontSize: '0.875rem',
    fontWeight: 600,
  },
  input: {
    fontFamily: 'inherit',
    fontSize: '1rem',
    color: 'inherit',
    backgroundColor: 'transparent',
    paddingBlock: '10px',
    paddingInline: '12px',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: { default: colors.border, ':focus': colors.accent },
    borderRadius: radius.sm,
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '1px',
    outlineColor: colors.accent,
  },
  button: {
    fontFamily: 'inherit',
    fontSize: '1rem',
    fontWeight: 600,
    paddingBlock: '11px',
    paddingInline: '16px',
    borderWidth: 0,
    borderRadius: radius.sm,
    color: colors.accentText,
    backgroundColor: colors.accent,
    cursor: { default: 'pointer', ':disabled': 'progress' },
    opacity: { default: 1, ':disabled': 0.6 },
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: colors.accent,
  },
  buttonSecondary: {
    color: colors.text,
    backgroundColor: 'transparent',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
  },
  error: {
    margin: 0,
    fontSize: '0.875rem',
    color: colors.danger,
  },
  footer: {
    marginTop: space.lg,
    marginBottom: 0,
    fontSize: '0.875rem',
    textAlign: 'center',
    color: colors.muted,
  },
  link: {
    fontWeight: 600,
    color: colors.accent,
  },
});

export const Card = (...children) => h('main', { sx: styles.card }, ...children);

export const Title = (text) => h('h1', { sx: styles.title }, text);

export const Subtitle = (text) => h('p', { sx: styles.subtitle }, text);

export function Button(label, { variant = 'primary', ...attrs } = {}) {
  return h(
    'button',
    { type: 'button', sx: [styles.button, variant === 'secondary' && styles.buttonSecondary], ...attrs },
    label,
  );
}

export const Link = (label, href) => h('a', { sx: styles.link, href }, label);

function Field({ label, name, ...inputAttrs }) {
  const id = `field-${name}`;
  return h(
    'div',
    { sx: styles.field },
    h('label', { sx: styles.label, for: id }, label),
    h('input', { sx: styles.input, id, name, required: true, ...inputAttrs }),
  );
}

/**
 * A titled card with a form. `onSubmit(values)` may throw; the error message is
 * shown above the submit button and the button is re-enabled.
 */
export function AuthForm({ title, subtitle, fields, submitLabel, onSubmit, footer }) {
  const error = h('p', { sx: styles.error, role: 'alert', hidden: true });
  const submit = Button(submitLabel, { type: 'submit' });

  const form = h(
    'form',
    {
      sx: styles.form,
      novalidate: true,
      on: {
        submit: async (event) => {
          event.preventDefault();
          error.hidden = true;
          submit.disabled = true;
          try {
            await onSubmit(Object.fromEntries(new FormData(form)));
          } catch (err) {
            error.textContent = err?.message || 'Something went wrong. Please try again.';
            error.hidden = false;
            submit.disabled = false;
          }
        },
      },
    },
    fields.map(Field),
    error,
    submit,
  );

  return Card(Title(title), Subtitle(subtitle), form, h('p', { sx: styles.footer }, footer));
}
