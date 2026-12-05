'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import type { AccountEvent, ApprovalEvent, DecisionEvent } from '@openbuy/merchant';
import { Badge, Button, Stack, Text } from '@/components/ui';
import type { BadgeTone } from '@/components/ui';
import { useAccount } from '@/components/dashboard/AccountContext';
import { PaymentDetails } from '@/components/dashboard/PaymentDetails';
import { approvalsByAttempt, paymentFromDecision } from '@/lib/payment-details';
import { formatEur } from '@/lib/products';
import { colors, radii, space } from '@/styles/tokens.stylex';

const OUTCOME: Record<DecisionEvent['outcome'], { label: string; tone: BadgeTone }> = {
  allow: { label: 'Allowed', tone: 'success' },
  needs_approval: { label: 'Needs OK', tone: 'warning' },
  reject: { label: 'Blocked', tone: 'danger' },
};

// Once the person was asked, show how that ended.
const APPROVAL: Record<ApprovalEvent['status'], { label: string; tone: BadgeTone }> = {
  pending: { label: 'Waiting for the person', tone: 'warning' },
  approved: { label: 'Approved by the person', tone: 'success' },
  declined: { label: 'Declined 402', tone: 'danger' },
  expired: { label: 'No answer 402', tone: 'danger' },
};

/** Every attempt the account's stores reported through the SDK, newest first. */
export function AttemptLog() {
  const { accountId, headers } = useAccount();
  const [events, setEvents] = useState<AccountEvent[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const response = await fetch('/api/v1/events', { headers });
    setEvents(((await response.json()) as { events: AccountEvent[] }).events);
  }, [headers]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load after mount, then poll
    void load();
    const timer = setInterval(() => void load(), 4000);
    return () => clearInterval(timer);
  }, [load]);

  const decisions = (events ?? []).filter((e): e is DecisionEvent => e.type === 'decision');
  const answers = useMemo(() => approvalsByAttempt(events ?? []), [events]);
  // By id, so the open details follow polling (e.g. the person's answer).
  const selected = useMemo(() => {
    const decision = decisions.find((d) => d.attemptId === selectedId);
    return decision ? paymentFromDecision(decision, accountId, answers.get(decision.attemptId)) : null;
  }, [decisions, selectedId, accountId, answers]);

  return (
    <Stack gap="md">
      <Stack direction="row" justify="between" align="center">
        <Stack gap="xxs">
          <Text weight="medium">Log of every attempt</Text>
          <Text size="xs" tone="tertiary">
            Reported by every store that uses your API key.
          </Text>
        </Stack>
        <Button variant="secondary" size="sm" onClick={() => void load()}>
          Refresh
        </Button>
      </Stack>
      {events === null ? (
        <Text size="sm" tone="tertiary">
          Loading…
        </Text>
      ) : decisions.length === 0 ? (
        <Text size="sm" tone="tertiary">
          No attempts yet. Buy something in “Try it”, or connect your store with the code in the SDK tab.
        </Text>
      ) : (
        <Stack as="ul" gap="none" xstyle={styles.list}>
          {decisions.map((attempt) => {
            const answer = answers.get(attempt.attemptId);
            const badge = answer ? APPROVAL[answer] : OUTCOME[attempt.outcome];
            return (
              <li key={attempt.attemptId} {...stylex.props(styles.item)}>
                <button
                  type="button"
                  onClick={() => setSelectedId(attempt.attemptId)}
                  aria-label={`Details: ${attempt.agent}, ${attempt.stage}${attempt.amount === undefined ? '' : `, ${formatEur(attempt.amount)}`}${attempt.buyer?.name ? `, for ${attempt.buyer.name}` : ''}`}
                  {...stylex.props(styles.row)}
                >
                <Stack gap="xxs">
                  <Text size="sm" weight="medium">
                    {attempt.agent} · {attempt.stage}
                    {attempt.amount === undefined ? '' : ` · ${formatEur(attempt.amount)}`}
                    {attempt.buyer?.name ? ` · for ${attempt.buyer.name}` : ''}
                  </Text>
                  <Text size="xs" tone="tertiary">
                    {new Date(attempt.at).toLocaleTimeString()}
                    {attempt.reason ? ` · ${attempt.reason}` : ''}
                  </Text>
                </Stack>
                <Badge tone={badge.tone}>
                  {badge.label}
                  {!answer && attempt.status ? ` ${attempt.status}` : ''}
                </Badge>
                </button>
              </li>
            );
          })}
        </Stack>
      )}
      <PaymentDetails payment={selected} onClose={() => setSelectedId(null)} />
    </Stack>
  );
}

const styles = stylex.create({
  list: { listStyle: 'none' },
  item: {
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: colors.border,
  },
  // The whole row is a button that opens the payment's details (and its receipt).
  row: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    width: '100%',
    paddingBlock: space.sm,
    paddingInline: space.xs,
    marginInline: `calc(-1 * ${space.xs})`,
    boxSizing: 'content-box',
    textAlign: 'start',
    fontFamily: 'inherit',
    color: 'inherit',
    backgroundColor: { default: 'transparent', ':hover': colors.fill },
    borderWidth: 0,
    borderStyle: 'none',
    borderRadius: radii.lg,
    cursor: 'pointer',
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineColor: colors.focusRing,
  },
});
