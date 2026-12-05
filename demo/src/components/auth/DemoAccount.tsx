'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { afterLoginPath } from './useRedirect';
import * as stylex from '@stylexjs/stylex';
import { Button, Card, Stack, Text } from '@/components/ui';
import { DEMO_ACCOUNT, logIn } from '@/lib/auth';
import { space } from '@/styles/tokens.stylex';

/** The fake demo account, visible on the login page, with a one-click login. */
export function DemoAccount() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <Card variant="panel" padding="md" xstyle={styles.card}>
      <Stack gap="sm">
        <Text size="sm" weight="medium">
          Demo account
        </Text>
        <Stack gap="xxs">
          <Text size="sm" tone="secondary">
            Email: <Text as="span" size="sm" mono tone="primary">{DEMO_ACCOUNT.email}</Text>
          </Text>
          <Text size="sm" tone="secondary">
            Password: <Text as="span" size="sm" mono tone="primary">{DEMO_ACCOUNT.password}</Text>
          </Text>
        </Stack>
        <Button
          variant="secondary"
          fullWidth
          disabled={pending}
          onClick={async () => {
            setPending(true);
            await logIn(DEMO_ACCOUNT);
            router.push(afterLoginPath());
          }}
        >
          {pending ? 'Please wait…' : 'Log in with the demo account'}
        </Button>
      </Stack>
    </Card>
  );
}

const styles = stylex.create({
  card: {
    marginBottom: space.lg,
  },
});
