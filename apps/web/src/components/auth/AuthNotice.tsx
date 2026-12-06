import type { ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Card, Heading, Stack, Text } from '@/components/ui';
import { space } from '@/styles/tokens.stylex';

/** A message in the auth layout's card, with no form: "Check your inbox", "Password changed". */
export function AuthNotice({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <Card xstyle={styles.card}>
      <Stack gap="md">
        <Heading level={1} size="lg">
          {title}
        </Heading>
        <Text size="sm" tone="secondary">
          {children}
        </Text>
        {actions ? <div {...stylex.props(styles.actions)}>{actions}</div> : null}
      </Stack>
    </Card>
  );
}

const styles = stylex.create({
  card: {
    width: '100%',
    maxWidth: '420px',
  },
  actions: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: space.xs,
    marginTop: space.xs,
  },
});
