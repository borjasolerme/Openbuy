'use client';

import { useEffect, useState } from 'react';
import { CodeBlock, Stack, Text } from '@/components/ui';
import { envSnippet, setupSnippet } from '@/lib/sdk-snippets';
import { useAccount } from './AccountContext';
import { ApiKey, maskedKey } from './ApiKey';

/** The account's API key, and the client setup that uses it. */
export function ConnectStore() {
  const { keyHint, newKey } = useAccount();
  const [endpoint, setEndpoint] = useState('https://your-openbuy-endpoint');

  useEffect(() => {
    // The platform's own address, which only the browser knows here.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after mount
    setEndpoint(window.location.origin);
  }, []);

  return (
    <Stack gap="md">
      <Text size="sm" tone="secondary">
        Your API key connects your server to this account. Put it in your server’s environment, never in browser code.
      </Text>
      <ApiKey />
      <CodeBlock label="Environment variable">{envSnippet(newKey ?? (keyHint ? maskedKey(keyHint) : 'ob_live_…'))}</CodeBlock>
      <CodeBlock label="Client setup">{setupSnippet(endpoint)}</CodeBlock>
    </Stack>
  );
}
