'use client';

import { useEffect, useState } from 'react';
import { Button, Code, Stack, Text } from '@/components/ui';
import { CodeBlock } from '@/components/demo/CodeBlock';
import { envSnippet, setupSnippet } from '@/lib/sdk-snippets';
import { useAccount } from './AccountContext';

/** The account's API key, and the client setup that uses it. */
export function ConnectStore() {
  const { apiKey } = useAccount();
  const [shown, setShown] = useState(false);
  const [endpoint, setEndpoint] = useState('https://your-openbuy-endpoint');

  useEffect(() => {
    // The platform's own address, which only the browser knows here.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after mount
    setEndpoint(window.location.origin);
  }, []);

  const masked = `${apiKey.slice(0, 12)}${'•'.repeat(16)}`;
  return (
    <Stack gap="md">
      <Text size="sm" tone="secondary">
        Your API key connects your store to this account. Put it in your server’s environment, never in browser code.
      </Text>
      <Stack direction="row" gap="sm" align="center" wrap>
        <Code>{shown ? apiKey : masked}</Code>
        <Button variant="ghost" size="sm" onClick={() => setShown((value) => !value)}>
          {shown ? 'Hide' : 'Show'}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => void navigator.clipboard.writeText(apiKey)}>
          Copy key
        </Button>
      </Stack>
      <CodeBlock label="Environment variable">{shown ? envSnippet(apiKey) : envSnippet(masked)}</CodeBlock>
      <CodeBlock label="Client setup">{setupSnippet(endpoint)}</CodeBlock>
    </Stack>
  );
}
