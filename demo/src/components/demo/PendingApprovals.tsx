'use client';

import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Stack, Text } from '@/components/ui';
import type { BadgeTone } from '@/components/ui';
import { formatEur } from '@/lib/products';

type ApprovalRow = {
  id: string;
  status: 'pending' | 'approved' | 'declined' | 'expired';
  merchant: string;
  amount: number;
  agent: string;
  expiresAt: string;
};

const STATUS: Record<Exclude<ApprovalRow['status'], 'pending'>, { label: string; tone: BadgeTone }> = {
  approved: { label: 'Approved', tone: 'success' },
  declined: { label: 'Declined', tone: 'danger' },
  expired: { label: 'Expired', tone: 'neutral' },
};

/** The bank's page on the person's phone: payments waiting for a Yes or No. */
export function PendingApprovals() {
  const [approvals, setApprovals] = useState<ApprovalRow[] | null>(null);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const response = await fetch('/api/approvals');
    setApprovals(((await response.json()) as { approvals: ApprovalRow[] }).approvals);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load after mount, then poll
    void load();
    const timer = setInterval(() => void load(), 3000);
    return () => clearInterval(timer);
  }, [load]);

  async function answer(id: string, yes: boolean) {
    const response = await fetch('/api/approvals', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id, answer: yes ? 'yes' : 'no', code: codes[id] ?? '' }),
    });
    const body = (await response.json()) as { error?: { message: string } };
    setErrors((current) => ({ ...current, [id]: response.ok ? '' : (body.error?.message ?? 'Something went wrong') }));
    await load();
  }

  if (approvals === null) {
    return (
      <Text size="sm" tone="tertiary">
        Loading…
      </Text>
    );
  }
  if (approvals.length === 0) {
    return (
      <Card variant="solid">
        <Text tone="secondary">
          Nothing to approve. In the demo store, press “Buy signed” on the €340 headphones: it is above the €300 the
          agent may spend alone, so the bank asks you here.
        </Text>
      </Card>
    );
  }

  return (
    <Stack gap="sm">
      {approvals.map((approval) => (
        <Card key={approval.id} variant="solid">
          {approval.status === 'pending' ? (
            <Stack gap="md">
              <Stack gap="xxs">
                <Text size="lg" weight="medium">
                  «Pay {formatEur(approval.amount)} to {approval.merchant}?»
                </Text>
                <Text size="sm" tone="secondary">
                  Asked by {approval.agent}. Expires at {new Date(approval.expiresAt).toLocaleTimeString()}.
                </Text>
              </Stack>
              <Field
                label="Code from your bank"
                hint="In the sandbox the code is 123."
                inputMode="numeric"
                autoComplete="one-time-code"
                value={codes[approval.id] ?? ''}
                onChange={(event) => setCodes((current) => ({ ...current, [approval.id]: event.target.value }))}
                {...(errors[approval.id] ? { error: errors[approval.id] } : {})}
              />
              <Stack direction="row" gap="sm">
                <Button onClick={() => void answer(approval.id, true)}>Yes</Button>
                <Button variant="secondary" onClick={() => void answer(approval.id, false)}>
                  No
                </Button>
              </Stack>
            </Stack>
          ) : (
            <Stack direction="row" justify="between" align="center" gap="md" wrap>
              <Text size="sm" tone="secondary">
                {formatEur(approval.amount)} to {approval.merchant}, asked by {approval.agent}
              </Text>
              <Badge tone={STATUS[approval.status].tone}>{STATUS[approval.status].label}</Badge>
            </Stack>
          )}
        </Card>
      ))}
    </Stack>
  );
}
