'use client';

import { useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Button, Code, Stack, Text } from '@/components/ui';
import { useAccount } from './AccountContext';

/** How the dashboard writes a key it only knows the end of. */
export const maskedKey = (hint: string) => `ob_live_${'•'.repeat(12)}${hint}`;

/**
 * The account's API key: create it, or replace it. Openbuy keeps only a hash,
 * so the full key is shown once, right after it is created.
 */
export function ApiKey() {
  const { keyHint, newKey, headers, update } = useAccount();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setConfirming(false);
    setError(null);
    const response = await fetch('/api/v1/account/key', { method: 'POST', headers }).catch(() => null);
    if (!response?.ok) {
      const body = (await response?.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
      // "Log in again" and "too many requests" say what to do; anything else gets the generic line.
      const known = body?.error?.code === 'login_again' || body?.error?.code === 'rate_limited';
      return setError((known && body?.error?.message) || 'Could not create a key. Please try again.');
    }
    const { apiKey, keyHint: hint } = (await response.json()) as { apiKey: string; keyHint: string };
    update({ newKey: apiKey, keyHint: hint });
  }

  return (
    <Stack gap="sm">
      {newKey ? (
        <>
          <Code xstyle={styles.key}>{newKey}</Code>
          <Stack direction="row" gap="xs" wrap align="center">
            <Button variant="secondary" size="sm" onClick={() => void navigator.clipboard.writeText(newKey)}>
              Copy
            </Button>
            <Text size="sm" tone="success" role="status">
              Copy it now: it is not shown again. Put it in OPENBUY_API_KEY on your server.
            </Text>
          </Stack>
        </>
      ) : keyHint ? (
        <Code xstyle={styles.key}>{maskedKey(keyHint)}</Code>
      ) : (
        <Text size="sm" tone="secondary">
          No key yet. Create one to connect your checkout.
        </Text>
      )}
      {!keyHint ? (
        <Button size="sm" xstyle={styles.button} onClick={() => void create()}>
          Create API key
        </Button>
      ) : confirming ? (
        <Stack gap="xs">
          <Text size="sm" tone="danger" role="alert">
            The current key stops working at once. Your server needs the new one in OPENBUY_API_KEY.
          </Text>
          <Stack direction="row" gap="xs">
            <Button size="sm" onClick={() => void create()}>
              Yes, replace it
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </Stack>
        </Stack>
      ) : (
        <Button variant="ghost" size="sm" xstyle={styles.button} onClick={() => setConfirming(true)}>
          Replace key
        </Button>
      )}
      {error ? (
        <Text size="sm" tone="danger" role="alert">
          {error}
        </Text>
      ) : null}
    </Stack>
  );
}

const styles = stylex.create({
  key: {
    alignSelf: 'flex-start',
    overflowWrap: 'anywhere',
  },
  button: {
    alignSelf: 'flex-start',
  },
});
