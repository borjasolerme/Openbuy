'use client';

import { useMemo, useState } from 'react';
import { Button, Card, Stack, Text } from '@/components/ui';
import type { Attempt } from '@/lib/attempts';
import { isPaid } from '@/lib/payment-details';
import { AttemptList } from './AttemptList';
import { useAttempts } from './AttemptsContext';

type Filter = 'all' | 'paid' | 'waiting' | 'refused';

// Paid, waiting and refused don't overlap: a "needs OK" attempt moves from
// waiting to paid or refused when the person answers.
const FILTERS: { id: Filter; label: string; match: (a: Attempt) => boolean }[] = [
  { id: 'all', label: 'All', match: () => true },
  { id: 'paid', label: 'Paid', match: (a) => isPaid(a) },
  { id: 'waiting', label: 'Waiting for OK', match: (a) => a.approval === 'pending' },
  {
    id: 'refused',
    label: 'Refused',
    match: (a) => a.outcome === 'blocked' || a.outcome === 'rejected' || a.approval === 'declined' || a.approval === 'expired',
  },
];

/** What is happening in the store: every attempt its SDK reported. */
export function Activity() {
  const { store, attempts } = useAttempts();
  const [filter, setFilter] = useState<Filter>('all');
  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map((f) => [f.id, (attempts ?? []).filter(f.match).length])) as Record<Filter, number>,
    [attempts],
  );
  const shown = useMemo(() => (attempts ?? []).filter(FILTERS.find((f) => f.id === filter)!.match), [attempts, filter]);

  return (
      <Card variant="solid">
        <Stack gap="md">
          <Stack gap="xxs">
            <Text weight="medium">Log of every attempt</Text>
            <Text size="xs" tone="tertiary">
              The same log as the globe, live: every request your stores reported through the SDK
              {store?.simulated ? ', plus the demo store’s simulated traffic' : ''}. Click one for its details.
            </Text>
          </Stack>
          <Stack as="div" direction="row" gap="xxs" wrap role="group" aria-label="Filter attempts">
            {FILTERS.map((f) => (
              <Button
                key={f.id}
                size="sm"
                variant={filter === f.id ? 'secondary' : 'ghost'}
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
              >
                {f.label} {attempts ? `(${counts[f.id]})` : ''}
              </Button>
            ))}
          </Stack>
          {attempts === null ? (
            <Text size="sm" tone="tertiary">
              Loading…
            </Text>
          ) : shown.length === 0 ? (
            <Text size="sm" tone="tertiary">
              {attempts.length === 0
                ? 'No attempts yet. Shop with the agent at /agent, or connect your store with the code in the SDK tab.'
                : 'No attempts match this filter.'}
            </Text>
          ) : (
            <AttemptList attempts={shown} />
          )}
        </Stack>
      </Card>
  );
}
