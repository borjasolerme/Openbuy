'use client';

import { useCallback, useEffect, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Badge, Button, Stack, Text } from '@/components/ui';
import type { BadgeTone } from '@/components/ui';
import { formatEur } from '@/lib/products';
import { colors, space } from '@/styles/tokens.stylex';

type Attempt = {
  id: string;
  at: string;
  agent: string;
  stage: string;
  amount: number | null;
  outcome: 'allow' | 'needs_approval' | 'reject';
  status: number | null;
  reason: string | null;
  approval: 'pending' | 'approved' | 'declined' | 'expired' | null;
  hasReceipt: boolean;
};

const OUTCOME: Record<Attempt['outcome'], { label: string; tone: BadgeTone }> = {
  allow: { label: 'Allowed', tone: 'success' },
  needs_approval: { label: 'Needs OK', tone: 'warning' },
  reject: { label: 'Blocked', tone: 'danger' },
};

// Once the person was asked, show how that ended.
const APPROVAL: Record<NonNullable<Attempt['approval']>, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Waiting for the person', tone: 'warning' },
  approved: { label: 'Approved by the person', tone: 'success' },
  declined: { label: 'Declined 402', tone: 'danger' },
  expired: { label: 'No answer 402', tone: 'danger' },
};

/** The log of every attempt, read from the SDK through /api/attempts. */
export function AttemptLog() {
  const [attempts, setAttempts] = useState<Attempt[] | null>(null);

  const load = useCallback(async () => {
    const response = await fetch('/api/attempts');
    setAttempts(((await response.json()) as { attempts: Attempt[] }).attempts);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once after mount
    void load();
  }, [load]);

  return (
    <Stack gap="md">
      <Stack direction="row" justify="between" align="center">
        <Text weight="medium">Log of every attempt</Text>
        <Button variant="secondary" size="sm" onClick={() => void load()}>
          Refresh
        </Button>
      </Stack>
      {attempts === null ? (
        <Text size="sm" tone="tertiary">
          Loading…
        </Text>
      ) : attempts.length === 0 ? (
        <Text size="sm" tone="tertiary">
          No attempts yet. Buy something in the demo store.
        </Text>
      ) : (
        <Stack as="ul" gap="none" xstyle={styles.list}>
          {attempts.map((attempt) => (
            <li key={attempt.id} {...stylex.props(styles.row)}>
              <Stack gap="xxs">
                <Text size="sm" weight="medium">
                  {attempt.agent} · {attempt.stage}
                  {attempt.amount === null ? '' : ` · ${formatEur(attempt.amount)}`}
                </Text>
                <Text size="xs" tone="tertiary">
                  {new Date(attempt.at).toLocaleTimeString()}
                  {attempt.reason ? ` · ${attempt.reason}` : ''}
                  {attempt.hasReceipt ? (
                    <>
                      {' · '}
                      <a href={`/api/receipts/${attempt.id}`} target="_blank" rel="noreferrer" {...stylex.props(styles.link)}>
                        Signed receipt (JSON)
                      </a>
                    </>
                  ) : null}
                </Text>
              </Stack>
              {attempt.approval ? (
                <Badge tone={APPROVAL[attempt.approval].tone}>{APPROVAL[attempt.approval].label}</Badge>
              ) : (
                <Badge tone={OUTCOME[attempt.outcome].tone}>
                  {OUTCOME[attempt.outcome].label}
                  {attempt.status ? ` ${attempt.status}` : ''}
                </Badge>
              )}
            </li>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

const styles = stylex.create({
  list: { listStyle: 'none' },
  link: { color: colors.text, textDecorationLine: 'underline', textUnderlineOffset: '3px' },
  row: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingBlock: space.sm,
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: colors.border,
  },
});
