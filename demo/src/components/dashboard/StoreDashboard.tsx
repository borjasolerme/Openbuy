'use client';

import { useMemo } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Badge, Card, Heading, Stack, Tag, Text } from '@/components/ui';
import { isCheckout, OUTCOME_LABEL, OUTCOMES, type Attempt, type Outcome } from '@/lib/attempts';
import { formatEur } from '@/lib/products';
import { colors, fontSizes, media, radii, space } from '@/styles/tokens.stylex';
import { AttemptList } from './AttemptList';
import { useAttempts } from './AttemptsContext';
import { Globe } from './Globe';

const LOG_ROWS = 12;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Live view of the signed-in person's store: globe, totals and the latest attempts. */
export function StoreDashboard() {
  const { store, attempts, connection } = useAttempts();
  // The globe and the totals are about purchases; browsing and cart stay in the log.
  const checkouts = useMemo(() => attempts?.filter(isCheckout) ?? null, [attempts]);
  // Only after data loads on the client: summarize() reads the clock, which
  // Cache Components forbids during prerender.
  const stats = useMemo(() => (checkouts ? summarize(checkouts) : null), [checkouts]);

  if (!store) return null;

  return (
    <Stack gap="lg">
      <Card padding="none" xstyle={styles.globeCard}>
        <div {...stylex.props(styles.globeHeader)}>
          <Stack gap="xxs">
            <Heading level={2} size="md">
              {store.name}
            </Heading>
            <Text size="sm" tone="secondary">
              {store.city} store, last 24 hours
            </Text>
          </Stack>
          <Stack direction="row" gap="xs" align="center" wrap>
            {store.simulated ? <Tag>Simulated data</Tag> : null}
            <Badge tone={connection === 'live' ? 'success' : 'neutral'} dot>
              {connection === 'live' ? 'Live' : connection === 'connecting' ? 'Connecting' : 'Reconnecting'}
            </Badge>
          </Stack>
        </div>

        <Globe store={store} attempts={checkouts ?? []} />

        <ul aria-label="Arc colors" {...stylex.props(styles.legend)}>
          {OUTCOMES.map((o) => (
            <li key={o} {...stylex.props(styles.legendItem)}>
              <span aria-hidden {...stylex.props(styles.swatch, swatch[o])} />
              {OUTCOME_LABEL[o]}
            </li>
          ))}
        </ul>
      </Card>

      <div {...stylex.props(styles.stats)}>
        <Stat label="Attempts" value={stats ? String(stats.total) : '–'} />
        <Stat label="Paid" value={stats ? formatTotal(stats.paidVolume) : '–'} detail={stats ? `${stats.counts.paid} orders` : undefined} />
        <Stat label="Waiting for OK" value={stats ? String(stats.counts.needs_approval) : '–'} />
        <Stat label="Blocked or rejected" value={stats ? String(stats.counts.blocked + stats.counts.rejected) : '–'} />
        <Stat label="Countries" value={stats ? String(stats.countries) : '–'} detail={stats?.topCountry ?? undefined} />
      </div>

      <Card>
        <Stack gap="md">
          <Stack direction="row" justify="between" align="baseline" wrap gap="xs">
            <Heading level={2} size="md">
              Latest attempts
            </Heading>
            {/* A plain hash link: the tabs follow the URL hash. */}
            <a href="#activity" {...stylex.props(styles.seeAll)}>
              See all in Activity
            </a>
          </Stack>
          {attempts === null ? (
            <Text size="sm" tone="tertiary">
              Loading…
            </Text>
          ) : attempts.length === 0 ? (
            <Text size="sm" tone="tertiary">
              No attempts yet. They appear here and on the globe as soon as an agent checks out.
            </Text>
          ) : (
            <AttemptList attempts={attempts} limit={LOG_ROWS} />
          )}
        </Stack>
      </Card>
    </Stack>
  );
}

function Stat({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <Card variant="panel" padding="none" xstyle={styles.stat}>
      <Stack gap="xxs">
        <Text as="span" size="xs" tone="secondary">
          {label}
        </Text>
        <Text as="span" weight="medium" tone="strong" xstyle={styles.statValue}>
          {value}
        </Text>
        {detail ? (
          <Text as="span" size="xs" tone="tertiary">
            {detail}
          </Text>
        ) : null}
      </Stack>
    </Card>
  );
}

/** Big totals without cents, so the figure fits its card ("€25,920", not "€25,920.00"). */
const formatTotal = (cents: number) =>
  cents >= 100_000
    ? new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(cents / 100)
    : formatEur(cents);

function summarize(list: (Attempt & { amount: number })[]) {
  const since = Date.now() - DAY_MS;
  const recent = list.filter((a) => a.at >= since);
  const counts: Record<Outcome, number> = { paid: 0, needs_approval: 0, blocked: 0, rejected: 0 };
  const byCountry = new Map<string, { city: string; n: number }>();
  let paidVolume = 0;
  for (const a of recent) {
    counts[a.outcome]++;
    if (a.outcome === 'paid') paidVolume += a.amount;
    const c = byCountry.get(a.from.country) ?? { city: a.from.city, n: 0 };
    c.n++;
    byCountry.set(a.from.country, c);
  }
  const top = [...byCountry.entries()].sort((a, b) => b[1].n - a[1].n)[0];
  return {
    total: recent.length,
    counts,
    paidVolume,
    countries: byCountry.size,
    topCountry: top ? `Most from ${top[0]} (${top[1].n})` : null,
  };
}

const styles = stylex.create({
  globeCard: {
    overflow: 'hidden',
  },
  globeHeader: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space.md,
    paddingTop: { default: space.lg, [media.sm]: '28px' },
    paddingInline: { default: space.lg, [media.sm]: '28px' },
  },
  legend: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: space.md,
    listStyle: 'none',
    paddingBottom: { default: space.lg, [media.sm]: '28px' },
    paddingInline: { default: space.lg, [media.sm]: '28px' },
  },
  legendItem: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.xs,
    fontSize: fontSizes.label,
    color: colors.textSecondary,
  },
  swatch: {
    width: '14px',
    height: '3px',
    borderRadius: radii.full,
  },
  // As many columns as fit at 140px or more: two on phones, five on wide screens.
  stats: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))',
    gap: space.sm,
  },
  stat: {
    padding: { default: space.md, [media.sm]: space.lg },
    minWidth: 0,
  },
  // Scales with the screen and never wraps.
  statValue: {
    fontSize: 'clamp(1.25rem, 1rem + 0.8vw, 1.5rem)',
    lineHeight: 1.2,
    whiteSpace: 'nowrap',
    fontVariantNumeric: 'tabular-nums',
  },
  seeAll: {
    fontSize: fontSizes.sm,
    color: colors.textSecondary,
    textDecorationLine: { default: 'none', ':hover': 'underline' },
    textUnderlineOffset: '3px',
  },
});

const swatch = stylex.create({
  paid: { backgroundColor: colors.success },
  needs_approval: { backgroundColor: colors.warning },
  blocked: { backgroundColor: colors.danger },
  rejected: { backgroundColor: colors.textSecondary },
});
