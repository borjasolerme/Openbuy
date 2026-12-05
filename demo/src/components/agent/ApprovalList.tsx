'use client';

import * as stylex from '@stylexjs/stylex';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Stack, Text } from '@/components/ui';
import type { BadgeTone } from '@/components/ui';
import { formatEur } from '@/lib/products';

type ApprovalRow = {
  id: string;
  /** The store's approvals endpoint, where the answer goes. */
  endpoint: string;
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

/**
 * Payments waiting for the person's Yes or No, from the approvals endpoints
 * of one or more stores. In real life this is the person's bank app, on their
 * phone; here it stands in for it.
 */
export function ApprovalList({
  endpoints,
  empty,
  pendingOnly = false,
  frame,
}: {
  endpoints: string[];
  /** Shown when nothing is waiting; null shows nothing. */
  empty: ReactNode;
  /** Only payments still waiting for an answer (the chat shows them like a bank notification). */
  pendingOnly?: boolean;
  /** Style of a frame drawn around the list, only while it has something to show (e.g. a popup). */
  frame?: stylex.StyleXStyles;
}) {
  const [approvals, setApprovals] = useState<ApprovalRow[] | null>(null);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const key = endpoints.join(' ');
  const load = useCallback(async () => {
    const lists = await Promise.all(
      key.split(' ').filter(Boolean).map(async (endpoint) => {
        const response = await fetch(endpoint);
        if (!response.ok) return [];
        const { approvals: rows } = (await response.json()) as { approvals: Omit<ApprovalRow, 'endpoint'>[] };
        return rows.map((row) => ({ ...row, endpoint }));
      }),
    );
    // Waiting ones first, then the most recent answers.
    const rows = lists.flat().sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || b.expiresAt.localeCompare(a.expiresAt));
    setApprovals((pendingOnly ? rows.filter((r) => r.status === 'pending') : rows).slice(0, 8));
  }, [key, pendingOnly]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load after mount, then poll
    void load();
    const timer = setInterval(() => void load(), 3000);
    return () => clearInterval(timer);
  }, [load]);

  async function answer({ id, endpoint }: ApprovalRow, yes: boolean) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id, answer: yes ? 'yes' : 'no', code: codes[id] ?? '' }),
    });
    const body = (await response.json()) as { error?: { message: string } };
    setErrors((current) => ({ ...current, [id]: response.ok ? '' : (body.error?.message ?? 'Your answer was not sent. Try again.') }));
    await load();
  }

  if (approvals === null) return null;
  if (approvals.length === 0) {
    if (empty === null) return null;
    return (
      <Text size="sm" tone="tertiary">
        {empty}
      </Text>
    );
  }

  const list = (
    <Stack gap="sm">
      {approvals.map((approval) => (
        <Card key={approval.id} variant="panel" padding="md">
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
                <Button onClick={() => void answer(approval, true)}>Yes</Button>
                <Button variant="secondary" onClick={() => void answer(approval, false)}>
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
  return frame ? (
    <div role="region" aria-label="Your bank" {...stylex.props(frame)}>
      {list}
    </div>
  ) : (
    list
  );
}
