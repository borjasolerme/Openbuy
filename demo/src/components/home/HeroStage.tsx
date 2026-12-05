'use client';

import { useEffect, useRef, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Text } from '@/components/ui';
import { colors, fonts, fontSizes, fontWeights, media, motion, radii, shadows, space, tracking } from '@/styles/tokens.stylex';
import type { Anchors, CheckpointColors, CheckpointEvent, CheckpointHandle, Identity } from './checkpointScene';

const eur = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

const IDENTITY: Record<Identity, string> = {
  verified: 'Verified agent',
  unknown: 'Unknown agent',
  bot: 'Bot',
  fake: 'Fake signature',
};

const FEED_SIZE = 4;

interface Stats {
  payments: number;
  revenue: number;
  blocked: number;
}

type FeedItem = CheckpointEvent & { key: number };

/** Shown before the scene loads and when WebGL isn't available: one loop of visitors. */
const STILL: { feed: FeedItem[]; stats: Stats } = {
  feed: [
    { key: 4, visit: { identity: 'verified', who: 'chatgpt.com', amount: 89 }, outcome: 'paid' },
    { key: 3, visit: { identity: 'fake', who: 'Fake chatgpt.com' }, outcome: 'blocked' },
    { key: 2, visit: { identity: 'unknown', who: 'Unsigned agent', amount: 340 }, outcome: 'approved' },
    { key: 1, visit: { identity: 'bot', who: 'Scraper' }, outcome: 'blocked' },
  ],
  stats: { payments: 3, revenue: 549, blocked: 2 },
};

function result(event: CheckpointEvent) {
  if (event.outcome === 'blocked') return { text: event.visit.identity === 'fake' ? 'Blocked · 401' : 'Blocked · 429', tone: 'danger' as const };
  const amount = eur.format(event.visit.amount ?? 0);
  return { text: event.outcome === 'approved' ? `Paid ${amount} after OK` : `Paid ${amount}`, tone: 'success' as const };
}

/**
 * Hero: who reaches the store's checkout (left), the Openbuy checkpoint in 3D
 * (three.js, client only), and what the store gets out of it (right): agent
 * payments, signed receipts, blocked bots. Lines join the lanes to the numbers.
 */
export function HeroStage() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const probesRef = useRef<HTMLDivElement>(null);
  const feedRef = useRef<HTMLDivElement>(null);
  const tileRefs = useRef<(HTMLDivElement | null)[]>([]);
  const anchorsRef = useRef<Anchors | null>(null);
  const keyRef = useRef(0);
  const [feed, setFeed] = useState<FeedItem[]>(STILL.feed);
  const [stats, setStats] = useState<Stats>(STILL.stats);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [lines, setLines] = useState<{ width: number; height: number; paths: string[] }>({ width: 0, height: 0, paths: [] });

  useEffect(() => {
    const container = canvasRef.current;
    const probes = probesRef.current;
    const stage = stageRef.current;
    if (!container || !probes || !stage) return;
    let disposed = false;
    let handle: CheckpointHandle | null = null;

    // Lines from the cards to the lanes, in stage coordinates.
    const drawLines = () => {
      const feedCard = feedRef.current;
      const anchors = anchorsRef.current;
      if (!feedCard || !anchors) return;
      const s = stage.getBoundingClientRect();
      const c = container.getBoundingClientRect();
      const f = feedCard.getBoundingClientRect();
      // Side by side only on wide screens; the stacked layout draws no lines.
      if (f.right > c.left + 1) return setLines({ width: 0, height: 0, paths: [] });
      const at = (p: { x: number; y: number }) => ({ x: c.left - s.left + p.x, y: c.top - s.top + p.y });
      const curve = (a: { x: number; y: number }, b: { x: number; y: number }) => {
        const k = (b.x - a.x) * 0.5;
        return `M${a.x},${a.y} C${a.x + k},${a.y} ${b.x - k},${b.y} ${b.x},${b.y}`;
      };
      const paths = [curve({ x: f.right - s.left, y: f.top - s.top + f.height / 2 }, at(anchors.entry))];
      const receipts = at(anchors.receipts);
      const blocked = at(anchors.blocked);
      [receipts, receipts, blocked].forEach((from, i) => {
        const t = tileRefs.current[i]?.getBoundingClientRect();
        if (t) paths.push(curve(from, { x: t.left - s.left, y: t.top - s.top + t.height / 2 }));
      });
      setLines({ width: s.width, height: s.height, paths });
    };

    const readColors = (): CheckpointColors => {
      const get = (key: string) => getComputedStyle(probes.querySelector(`[data-probe="${key}"]`)!).color;
      const bg = get('bg').match(/\d+/g)?.map(Number) ?? [255, 255, 255];
      return {
        base: get('base'),
        lane: get('lane'),
        neutral: get('neutral'),
        agent: get('agent'),
        waiting: get('waiting'),
        blocked: get('blocked'),
        receipt: get('receipt'),
        dark: (bg[0] + bg[1] + bg[2]) / 3 < 128,
      };
    };

    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    import('./checkpointScene')
      .then(({ createCheckpoint }) => {
        if (disposed) throw new Error('unmounted');
        if (!reducedMotion) {
          // Live from here: the feed and the numbers start from zero.
          setFeed([]);
          setStats({ payments: 0, revenue: 0, blocked: 0 });
        }
        return createCheckpoint(container, {
          colors: readColors(),
          reducedMotion,
          onEvent: (event) => {
            if (disposed) return;
            setFeed((items) => [{ ...event, key: ++keyRef.current }, ...items].slice(0, FEED_SIZE));
            setStats((s) =>
              event.outcome === 'blocked'
                ? { ...s, blocked: s.blocked + 1 }
                : { ...s, payments: s.payments + 1, revenue: s.revenue + (event.visit.amount ?? 0) },
            );
          },
          onAnchors: (anchors) => {
            anchorsRef.current = anchors;
            drawLines();
          },
        });
      })
      .then((created) => {
        if (disposed) return created.dispose();
        handle = created;
        setStatus('ready');
      })
      .catch((error) => {
        if (disposed) return;
        console.warn('3D checkpoint unavailable:', error);
        setStatus('error');
        setFeed(STILL.feed);
        setStats(STILL.stats);
      });

    // Theme changes: the toggle edits <html>, the system setting fires a media event.
    const refresh = () => handle?.setColors(readColors());
    const observer = new MutationObserver(refresh);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
    const dark = matchMedia('(prefers-color-scheme: dark)');
    dark.addEventListener('change', refresh);
    // The cards move with the layout too (the canvas reports its anchors on resize).
    const resize = new ResizeObserver(drawLines);
    resize.observe(stage);

    return () => {
      disposed = true;
      observer.disconnect();
      resize.disconnect();
      dark.removeEventListener('change', refresh);
      handle?.dispose();
    };
  }, []);

  const tiles = [
    { label: 'Paid by agents', value: eur.format(stats.revenue), note: `${stats.payments} ${stats.payments === 1 ? 'payment' : 'payments'}` },
    { label: 'Signed receipts', value: String(stats.payments), note: 'One per payment, for disputes' },
    { label: 'Blocked', value: String(stats.blocked), note: 'Bots and fake signatures' },
  ];

  return (
    <div ref={stageRef} {...stylex.props(styles.stage)}>
      {lines.paths.length ? (
        <svg aria-hidden width={lines.width} height={lines.height} {...stylex.props(styles.lines)}>
          {lines.paths.map((d, i) => (
            <path key={i} d={d} {...stylex.props(styles.line)} />
          ))}
        </svg>
      ) : null}

      {/* Who reached the checkout. */}
      <div ref={feedRef} {...stylex.props(styles.feed)}>
        <Text size="sm" weight="medium" xstyle={styles.cardTitle}>
          At your checkout
        </Text>
        <ol {...stylex.props(styles.feedList)}>
          {feed.length === 0 ? (
            <li {...stylex.props(styles.feedEmpty)}>
              <Text as="span" size="xs" tone="tertiary">
                Waiting for the first visitor…
              </Text>
            </li>
          ) : null}
          {feed.map((item) => {
            const r = result(item);
            return (
              <li key={item.key} {...stylex.props(styles.feedRow)}>
                <span {...stylex.props(styles.feedWho)}>
                  <Text as="span" size="sm" tone="strong" xstyle={styles.oneLine}>
                    {IDENTITY[item.visit.identity]}
                  </Text>
                  <span {...stylex.props(styles.mono, styles.oneLine)}>{item.visit.who}</span>
                </span>
                <span {...stylex.props(styles.feedResult, tone[r.tone])}>{r.text}</span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* The checkpoint. */}
      <div {...stylex.props(styles.center)}>
        <div ref={canvasRef} {...stylex.props(styles.canvas, status === 'ready' && styles.canvasReady, status === 'error' && styles.hidden)} />
      </div>

      {/* What the store gets. */}
      <div {...stylex.props(styles.tiles)}>
        {tiles.map((tile, i) => (
          <div
            key={tile.label}
            ref={(element) => {
              tileRefs.current[i] = element;
            }}
            {...stylex.props(styles.tile)}
          >
            <span {...stylex.props(styles.tileLabel)}>{tile.label}</span>
            <span {...stylex.props(styles.tileValue)}>{tile.value}</span>
            <span {...stylex.props(styles.tileNote)}>{tile.note}</span>
          </div>
        ))}
      </div>

      {/* Hidden swatches: the scene reads their computed colors (tokens → WebGL). */}
      <div ref={probesRef} aria-hidden {...stylex.props(styles.probes)}>
        <span data-probe="lane" {...stylex.props(probe.lane)} />
        <span data-probe="neutral" {...stylex.props(probe.neutral)} />
        <span data-probe="agent" {...stylex.props(probe.agent)} />
        <span data-probe="waiting" {...stylex.props(probe.waiting)} />
        <span data-probe="blocked" {...stylex.props(probe.blocked)} />
        <span data-probe="receipt" {...stylex.props(probe.receipt)} />
        <span data-probe="base" {...stylex.props(probe.base)} />
        <span data-probe="bg" {...stylex.props(probe.bg)} />
      </div>
    </div>
  );
}

const fadeIn = stylex.keyframes({
  from: { opacity: 0, transform: 'scale(0.97)' },
  to: { opacity: 1, transform: 'scale(1)' },
});

const rowIn = stylex.keyframes({
  from: { opacity: 0, transform: 'translateY(-6px)' },
  to: { opacity: 1, transform: 'translateY(0)' },
});

const styles = stylex.create({
  // Phones: picture, feed, numbers. Tablets: picture across, feed and numbers
  // side by side. Wide: feed | picture | numbers, joined by lines.
  stage: {
    position: 'relative',
    display: 'grid',
    gridTemplateAreas: {
      default: '"canvas" "feed" "tiles"',
      [media.md]: '"canvas canvas" "feed tiles"',
      [media.lg]: '"feed canvas tiles"',
    },
    gridTemplateColumns: {
      default: 'minmax(0, 1fr)',
      [media.md]: 'minmax(0, 1fr) minmax(0, 1fr)',
      [media.lg]: 'minmax(0, 250px) minmax(0, 1fr) minmax(0, 200px)',
    },
    alignItems: { default: 'start', [media.lg]: 'center' },
    gap: { default: space.md, [media.lg]: space.lg },
    width: '100%',
    textAlign: 'start',
  },
  lines: {
    position: 'absolute',
    inset: 0,
    pointerEvents: 'none',
    overflow: 'visible',
  },
  line: {
    fill: 'none',
    stroke: colors.borderStrong,
    strokeWidth: 1,
  },
  feed: {
    gridArea: 'feed',
    position: 'relative',
    width: '100%',
    backgroundColor: colors.surfaceRaised,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.xl,
    boxShadow: shadows.raised,
  },
  cardTitle: {
    paddingBlock: space.sm,
    paddingInline: space.md,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: colors.border,
  },
  // Room for every row, so the card doesn't change height.
  feedList: {
    display: 'flex',
    flexDirection: 'column',
    minHeight: '224px',
    listStyle: 'none',
  },
  feedEmpty: {
    paddingBlock: space.sm,
    paddingInline: space.md,
  },
  feedRow: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xxxs,
    paddingBlock: space.xs,
    paddingInline: space.md,
    borderTopWidth: { default: '1px', ':first-child': 0 },
    borderTopStyle: 'solid',
    borderTopColor: colors.borderSubtle,
    animationName: { default: rowIn, [media.reducedMotion]: 'none' },
    animationDuration: motion.durationBase,
    animationTimingFunction: motion.easeOut,
  },
  feedWho: {
    display: 'flex',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: space.sm,
    minWidth: 0,
  },
  oneLine: {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  mono: {
    flexShrink: 0,
    maxWidth: '50%',
    fontFamily: fonts.mono,
    fontSize: fontSizes.xs,
    color: colors.textTertiary,
  },
  feedResult: {
    fontFamily: fonts.mono,
    fontSize: fontSizes.xs,
  },
  center: {
    gridArea: 'canvas',
    position: 'relative',
    minWidth: 0,
  },
  hidden: {
    display: 'none',
  },
  canvas: {
    width: '100%',
    height: { default: '210px', [media.sm]: '300px', [media.md]: '360px', [media.lg]: '460px' },
    opacity: 0,
  },
  canvasReady: {
    opacity: 1,
    animationName: { default: fadeIn, [media.reducedMotion]: 'none' },
    animationDuration: '900ms',
    animationTimingFunction: motion.easeEmphasized,
  },
  // Phones: three compact numbers in a row. Tablets and up: stacked cards.
  tiles: {
    gridArea: 'tiles',
    position: 'relative',
    display: 'grid',
    gridTemplateColumns: { default: 'repeat(3, minmax(0, 1fr))', [media.md]: '1fr' },
    gap: space.xs,
    width: '100%',
  },
  tile: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xxxs,
    minWidth: 0,
    paddingBlock: space.sm,
    paddingInline: { default: space.sm, [media.sm]: space.md },
    backgroundColor: colors.surfaceRaised,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.lg,
  },
  tileLabel: {
    fontSize: fontSizes.xs,
    color: colors.textSecondary,
  },
  tileValue: {
    fontSize: { default: fontSizes.xl, [media.sm]: fontSizes.xxl },
    fontWeight: fontWeights.display,
    letterSpacing: tracking.display,
    fontVariantNumeric: 'tabular-nums',
    color: colors.textStrong,
  },
  tileNote: {
    display: { default: 'none', [media.sm]: 'block' },
    fontSize: fontSizes.xs,
    color: colors.textTertiary,
  },
  probes: {
    position: 'absolute',
    width: 0,
    height: 0,
    overflow: 'hidden',
    pointerEvents: 'none',
  },
});

const tone = stylex.create({
  success: { color: colors.success },
  danger: { color: colors.danger },
});

const probe = stylex.create({
  lane: { color: colors.borderStrong },
  neutral: { color: colors.textTertiary },
  agent: { color: colors.accent },
  waiting: { color: colors.warning },
  blocked: { color: colors.danger },
  receipt: { color: colors.emphasis },
  base: { color: colors.surfaceRaised },
  bg: { color: colors.bg },
});
