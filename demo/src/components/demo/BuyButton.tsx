'use client';

import { useState } from 'react';
import { Button, Stack, Text } from '@/components/ui';
import { useAccount } from '@/components/dashboard/AccountContext';
import { currentUser } from '@/lib/auth';

type Result = { text: string; needsApproval: boolean };

/**
 * Buys as an AI agent would: the demo agent sends a checkout to the account's
 * demo store, either signed (a trusted, verified agent) or unsigned (an unknown agent).
 */
const buyerOf = (user: ReturnType<typeof currentUser>) => (user ? { name: user.name, email: user.email } : undefined);

export function BuyButtons({ productId }: { productId: string }) {
  const { accountId } = useAccount();
  const [result, setResult] = useState<Result | null>(null);
  const [pending, setPending] = useState(false);

  async function buy(signed: boolean) {
    setPending(true);
    try {
      const response = await fetch(`/api/demo-store/${accountId}/agent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        // The agent buys for you: it tells the store who the purchase is for.
        body: JSON.stringify({ productId, signed, buyer: buyerOf(currentUser()) }),
      });
      const body = (await response.json()) as { status?: string; error?: { code: string } };
      setResult({
        text: `${signed ? 'Signed' : 'Unsigned'}: ${response.status} ${body.status ?? body.error?.code ?? 'error'}`,
        needsApproval: response.status === 202,
      });
    } catch {
      setResult({ text: 'Request failed', needsApproval: false });
    } finally {
      setPending(false);
    }
  }

  return (
    <Stack gap="xs" align="end">
      <Stack direction="row" gap="xs">
        <Button variant="secondary" size="sm" disabled={pending} onClick={() => void buy(true)}>
          Buy signed
        </Button>
        <Button variant="ghost" size="sm" disabled={pending} onClick={() => void buy(false)}>
          Buy unsigned
        </Button>
      </Stack>
      {result ? (
        <Text as="span" size="xs" tone="secondary" mono role="status">
          {result.text}
          {result.needsApproval ? ' → answer it in Activity' : ''}
        </Text>
      ) : null}
    </Stack>
  );
}
