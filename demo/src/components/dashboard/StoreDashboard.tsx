'use client';

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Badge, Card, Heading, Stack, Tag, Text } from '@/components/ui';
import type { BadgeTone } from '@/components/ui';
import { currentUser, type User } from '@/lib/auth';
import { OUTCOME_LABEL, OUTCOMES, STREAM_EVENT, type Attempt, type Outcome } from '@/lib/attempts';
import { formatEur } from '@/lib/products';
import { storeForUser, type Store } from '@/lib/stores';
import { colors, fontSizes, media, radii, space } from '@/styles/tokens.stylex';
import { Globe } from './Globe';
import { PaymentDetails } from './PaymentDetails';

const KEEP = 500;
const LOG_ROWS = 12;
const DAY_MS = 24 * 60 * 60 * 1000;

const OUTCOME_TONE: Record<Outcome, BadgeTone> = {
  paid: 'success',
  needs_approval: 'warning',
  blocked: 'danger',
  rejected: 'neutral',
};

type Connection = 'connecting' | 'live' | 'reconnecting';

/** Live view of the signed-in person's store: globe, totals and the attempt log. */
export function StoreDashboard() {
  // The session lives in localStorage: read it as an external store. The
  // snapshot is a string so it stays referentially stable between reads.
  const session = useSyncExternalStore(subscribeToSession, readSession, () => null);
  const store = useMemo<Store | null>(() => (session ? storeForUser(JSON.parse(session) as User) : null), [session]);
  const [attempts, setAttempts] = useState<Attempt[] | null>(null);
  const [connection, setConnection] = useState<Connection>('connecting');
  // By id, so the open details follow live updates (e.g. the person's answer).
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = useMemo(() => attempts?.find((a) => a.id === selectedId) ?? null, [attempts, selectedId]);

  // Snapshot, then live updates over Server-Sent Events.
  useEffect(() => {
    if (!store) return;
    let cancelled = false;
    const base = `/api/stores/${encodeURIComponent(store.id)}/attempts`;

    fetch(`${base}?limit=200`, { cache: 'no-store' })
      .then((r) => r.json() as Promise<{ attempts: Attempt[] }>)
      .then(({ attempts: initial }) => {
        if (!cancelled) setAttempts((live) => merge(initial, live ?? []));
      })
      .catch(() => !cancelled && setAttempts((live) => live ?? []));

    const source = new EventSource(`${base}/stream`);
    source.addEventListener(STREAM_EVENT.ready, () => setConnection('live'));
    source.addEventListener(STREAM_EVENT.attempt, (event) => {
      const attempt = JSON.parse((event as MessageEvent<string>).data) as Attempt;
      setAttempts((prev) => merge([attempt], prev ?? []));
    });
    // EventSource reconnects by itself; just reflect it.
    source.onerror = () => setConnection('reconnecting');

    return () => {
      cancelled = true;
      source.close();
    };
  }, [store]);

  // Only after data loads on the client: summarize() reads the clock, which
  // Cache Components forbids during prerender.
  const stats = useMemo(() => (attempts ? summarize(attempts) : null), [attempts]);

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
              Agents buying from {store.city}, worldwide · last 24 h
            </Text>
          </Stack>
          <Stack direction="row" gap="xs" align="center" wrap>
            {store.simulated ? <Tag>Simulated data</Tag> : null}
            <Badge tone={connection === 'live' ? 'success' : 'neutral'} dot>
              {connection === 'live' ? 'Live' : connection === 'connecting' ? 'Connecting' : 'Reconnecting'}
            </Badge>
          </Stack>
        </div>

        <Globe store={store} attempts={attempts ?? []} />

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
        <Stat label="Paid" value={stats ? formatEur(stats.paidVolume) : '–'} detail={stats ? `${stats.counts.paid} orders` : undefined} />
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
            <Text size="sm" tone="tertiary">
              Click a payment for its details
            </Text>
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
            <ol {...stylex.props(styles.log)}>
              {attempts.slice(0, LOG_ROWS).map((a) => (
                <li key={a.id} {...stylex.props(styles.item)}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(a.id)}
                    aria-label={`Details: ${formatEur(a.amount)} ${a.productName}, ${OUTCOME_LABEL[a.outcome]}${a.buyer?.name ? `, for ${a.buyer.name}` : ''}`}
                    {...stylex.props(styles.row)}
                  >
                  <Text as="span" size="xs" tone="tertiary" mono xstyle={styles.time}>
                    {formatTime(a.at)}
                  </Text>
                  <span {...stylex.props(styles.who)}>
                    <Text as="span" size="sm" weight="medium" tone="strong">
                      {a.agent}
                    </Text>
                    <Text as="span" size="xs" tone="tertiary">
                      {a.buyer?.name ? `For ${a.buyer.name} · ` : ''}
                      {a.from.city}
                    </Text>
                  </span>
                  <span {...stylex.props(styles.what)}>
                    <Text as="span" size="sm" tone="primary">
                      {formatEur(a.amount)}
                    </Text>
                    <Text as="span" size="xs" tone="tertiary">
                      {a.productName}
                    </Text>
                  </span>
                  <span {...stylex.props(styles.result)}>
                    <Badge tone={OUTCOME_TONE[a.outcome]}>
                      {OUTCOME_LABEL[a.outcome]} · {a.status}
                    </Badge>
                    <Text as="span" size="xs" tone="tertiary">
                      {a.reason}
                    </Text>
                  </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </Stack>
      </Card>

      <PaymentDetails payment={selected} onClose={() => setSelectedId(null)} />
    </Stack>
  );
}

function Stat({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <Card variant="panel" padding="md">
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

function readSession() {
  const user = currentUser();
  return user ? JSON.stringify(user) : null;
}

function subscribeToSession(onChange: () => void) {
  window.addEventListener('storage', onChange); // log in/out in another tab
  return () => window.removeEventListener('storage', onChange);
}

/** Newest first, no duplicates, bounded. */
function merge(incoming: Attempt[], current: Attempt[]) {
  const seen = new Set<string>();
  return [...incoming, ...current]
    .filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true)))
    .sort((a, b) => b.at - a.at)
    .slice(0, KEEP);
}

function summarize(list: Attempt[]) {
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

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const formatTime = (at: number) => timeFormat.format(at);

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
  stats: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
    gap: space.sm,
  },
  statValue: {
    fontSize: fontSizes.xxl,
    lineHeight: 1.2,
  },
  log: {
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
  who: {
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
  },
  what: {
    display: 'flex',
    flexDirection: 'column',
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

const swatch = stylex.create({
  paid: { backgroundColor: colors.success },
  needs_approval: { backgroundColor: colors.warning },
  blocked: { backgroundColor: colors.danger },
  rejected: { backgroundColor: colors.textSecondary },
});
