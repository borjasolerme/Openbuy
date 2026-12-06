'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Button, Card, Field, Heading, Text } from '@/components/ui';
import type { FieldProps } from '@/components/ui';
import { colors, fontSizes, radii, space } from '@/styles/tokens.stylex';

type AuthCardProps = {
  title: string;
  subtitle?: string;
  fields: (FieldProps & { name: string })[];
  submitLabel: string;
  /** Receives the form values. Throw an Error to show its message. */
  onSubmit: (values: Record<string, string>) => Promise<void>;
  footer: ReactNode;
  /** Shown between the title and the form. */
  before?: ReactNode;
  /** Inside the form, after the fields (e.g. a checkbox). */
  extra?: ReactNode;
};

export function AuthCard({ title, subtitle, fields, submitLabel, onSubmit, footer, before, extra }: AuthCardProps) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(
      [...new FormData(event.currentTarget)].map(([key, value]) => [key, String(value)]),
    );
    setError(null);
    setPending(true);
    try {
      await onSubmit(values);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setPending(false);
    }
  }

  return (
    <Card xstyle={styles.card}>
      <header {...stylex.props(styles.header)}>
        <Heading level={1} size="lg">
          {title}
        </Heading>
        {subtitle ? (
          <Text size="sm" tone="secondary">
            {subtitle}
          </Text>
        ) : null}
      </header>

      {before}

      <form noValidate onSubmit={handleSubmit} {...stylex.props(styles.form)}>
        {fields.map((field) => (
          <Field key={field.name} required {...field} />
        ))}

        {extra}

        {error ? (
          <p role="alert" {...stylex.props(styles.error)}>
            {error}
          </p>
        ) : null}

        <Button type="submit" size="lg" fullWidth disabled={pending} aria-busy={pending}>
          {pending ? 'Please wait…' : submitLabel}
        </Button>
      </form>

      {footer ? (
        <Text size="sm" tone="tertiary" xstyle={styles.footer}>
          {footer}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = stylex.create({
  card: {
    width: '100%',
    maxWidth: '420px',
  },
  header: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xxs,
    marginBottom: space.lg,
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.md,
  },
  error: {
    paddingBlock: space.xs,
    paddingInline: space.sm,
    fontSize: fontSizes.sm,
    color: colors.danger,
    backgroundColor: colors.dangerSubtle,
    borderRadius: radii.md,
  },
  footer: {
    marginTop: space.lg,
    textAlign: 'center',
  },
});
