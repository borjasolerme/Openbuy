'use client';

import { useMemo, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Badge, Text } from '@/components/ui';
import type { BadgeTone } from '@/components/ui';
import { APPROVAL_LABEL, outcomeLabel, type ApprovalStatus, type Attempt, type Outcome } from '@/lib/attempts';
import { formatEur } from '@/lib/products';
import { colors, media, radii, space } from '@/styles/tokens.stylex';
import { PaymentDetails } from './PaymentDetails';

const OUTCOME_TONE: Record<Outcome, BadgeTone> = {
  paid: 'success',
  needs_approval: 'warning',
  blocked: 'danger',
  rejected: 'neutral',
};

const APPROVAL_TONE: Record<ApprovalStatus, BadgeTone> = {
  pending: 'warning',
  approved: 'success',
  declined: 'danger',
  expired: 'danger',
};

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** What a row shows as the amount: the price, or the stage for browsing and cart requests. */
const amountLabel = (a: Attempt) =>
  a.amount !== undefined ? formatEur(a.amount) : a.stage ? `${a.stage[0].toUpperCase()}${a.stage.slice(1)}` : '–';

/**
 * Rows of attempts (newest first). Each row is a button that opens the
 * payment details; the open panel follows live updates of that attempt.
 * Used by the Globe tab (latest few) and the Activity tab (all).
 */
export function AttemptList({ attempts, limit }: { attempts: Attempt[]; limit?: number }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = useMemo(() => attempts.find((a) => a.id === selectedId) ?? null, [attempts, selectedId]);
  const rows = limit ? attempts.slice(0, limit) : attempts;

  return (
    <>
      <ol {...stylex.props(styles.list)}>
        {rows.map((a) => {
          const badge = a.approval
            ? { tone: APPROVAL_TONE[a.approval], label: APPROVAL_LABEL[a.approval] }
            : { tone: OUTCOME_TONE[a.outcome], label: `${outcomeLabel(a)} · ${a.status}` };
          return (
            <li key={a.id} {...stylex.props(styles.item)}>
              <button
                type="button"
                onClick={() => setSelectedId(a.id)}
                aria-label={`Details: ${amountLabel(a)} ${a.productName}, ${badge.label}${a.buyer?.name ? `, for ${a.buyer.name}` : ''}`}
                {...stylex.props(styles.row)}
              >
                <Text as="span" size="xs" tone="tertiary" mono xstyle={styles.time}>
                  {timeFormat.format(a.at)}
                </Text>
                <span {...stylex.props(styles.stack)}>
                  <Text as="span" size="sm" weight="medium" tone="strong">
                    {a.agent}
                  </Text>
                  <Text as="span" size="xs" tone="tertiary">
                    {a.buyer?.name ? `For ${a.buyer.name} · ` : ''}
                    {a.from.city}
                  </Text>
                </span>
                <span {...stylex.props(styles.stack, styles.amount)}>
                  <Text as="span" size="sm" tone="primary">
                    {amountLabel(a)}
                  </Text>
                  <Text as="span" size="xs" tone="tertiary">
                    {a.productName}
                  </Text>
                </span>
                <span {...stylex.props(styles.result)}>
                  <Badge tone={badge.tone}>{badge.label}</Badge>
                  <Text as="span" size="xs" tone="tertiary">
                    {a.reason}
                  </Text>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <PaymentDetails payment={selected} onClose={() => setSelectedId(null)} />
    </>
  );
}

const styles = stylex.create({
  list: {
    display: 'flex',
    flexDirection: 'column',
    listStyle: 'none',
  },
  item: {
    borderTopWidth: { default: '1px', ':first-child': 0 },
    borderTopStyle: 'solid',
    borderTopColor: colors.border,
  },
  // The whole row is a button that opens the payment's details.
  row: {
    display: 'grid',
    gridTemplateColumns: { default: '1fr auto', [media.md]: '72px 1.4fr 1fr 1.6fr' },
    alignItems: 'center',
    columnGap: space.md,
    rowGap: space.xs,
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
  time: {
    display: { default: 'none', [media.md]: 'block' },
  },
  stack: {
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
  },
  amount: {
    alignItems: { default: 'flex-end', [media.md]: 'flex-start' },
  },
  result: {
    gridColumn: { default: '1 / -1', [media.md]: 'auto' },
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.xs,
  },
});
