'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import * as stylex from '@stylexjs/stylex';
import { Badge, Button, Card, Heading, Stack, Text } from '@/components/ui';
import { currentUser, logOut, type User } from '@/lib/auth';
import { useAuthRedirect } from './useRedirect';

export function AccountPanel() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  useAuthRedirect('user');

  // localStorage is only readable after hydration.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional one-time read after mount
  useEffect(() => setUser(currentUser()), []);

  if (!user) return null;

  return (
    <Card xstyle={styles.card}>
      <Stack gap="lg">
        <Stack gap="xs" align="start">
          <Badge tone="success" dot>
            Signed in
          </Badge>
          <Heading level={1} size="lg">
            Hi, {user.name}
          </Heading>
          <Text size="sm" tone="secondary">
            You&apos;re logged in as {user.email}.
          </Text>
        </Stack>
        <Stack direction="row" gap="sm" wrap>
          <Button href="/design-system" variant="secondary">
            Design system
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              logOut();
              router.push('/login');
            }}
          >
            Log out
          </Button>
        </Stack>
      </Stack>
    </Card>
  );
}

const styles = stylex.create({
  card: {
    width: '100%',
    maxWidth: '420px',
  },
});
