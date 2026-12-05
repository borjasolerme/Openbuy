'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Text } from '@/components/ui';
import { colors, fonts, fontSizes, fontWeights, media, motion, radii, shadows, space, tracking } from '@/styles/tokens.stylex';
import { LIMIT, PURCHASES, type PurchaseStatus, type RingColors, type RingHandle, type RingState } from './limitRingScene';

export interface ProtocolTile {
  name: string;
  by: string;
  url?: string;
}

const eur = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

/** The end of the story: shown before the scene loads, and when WebGL isn't available. */
const FINAL: RingState = { statuses: ['paid', 'approved', 'blocked'], spent: 460 };

const SHORT_NAMES = ['Keyboard', 'Headphones', 'Camera'];

const NOTE: Record<PurchaseStatus, string> = {
  pending: '',
  paying: 'checking…',
  paid: 'paid at once',
  waiting: 'waiting for your OK',
  approved: 'paid after your OK',
  blocked: 'blocked, above €500',
};

/** What the store answers the agent for a purchase in this state (SDK responses). */
const RESPONSE: Partial<Record<PurchaseStatus, { code: number; tone: 'success' | 'warning' | 'danger' }>> = {
  paid: { code: 200, tone: 'success' },
  waiting: { code: 202, tone: 'warning' },
  approved: { code: 200, tone: 'success' },
  blocked: { code: 403, tone: 'danger' },
};

/**
 * Hero: the agent on the left, the person's monthly limit as a 3D ring in the
 * middle (three.js, client only), and the protocols Openbuy reads on the
 * right, joined by hairlines. The agent's steps follow the ring.
 */
export function HeroStage({ protocols }: { protocols: ProtocolTile[] }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const probesRef = useRef<HTMLDivElement>(null);
  const agentRef = useRef<HTMLDivElement>(null);
  const visualRef = useRef<HTMLDivElement>(null);
  const tilesRef = useRef<HTMLUListElement>(null);
  const [state, setState] = useState<RingState>(FINAL);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [lines, setLines] = useState<{ width: number; height: number; paths: string[] }>({ width: 0, height: 0, paths: [] });

  // Mount the ring.
  useEffect(() => {
    const container = canvasRef.current;
    const probes = probesRef.current;
    if (!container || !probes) return;
    let disposed = false;
    let handle: RingHandle | null = null;

    const readColors = (): RingColors => {
      const get = (key: string) => getComputedStyle(probes.querySelector(`[data-probe="${key}"]`)!).color;
      const bg = get('bg').match(/\d+/g)?.map(Number) ?? [255, 255, 255];
      return {
        track: get('track'),
        tick: get('tick'),
        spent: get('spent'),
        waiting: get('waiting'),
        blocked: get('blocked'),
        agent: get('agent'),
        dark: (bg[0] + bg[1] + bg[2]) / 3 < 128,
      };
    };

    import('./limitRingScene')
      .then(({ createLimitRing }) =>
        createLimitRing(container, {
          colors: readColors(),
          reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          onState: setState,
          hoverArea: stageRef.current,
        }),
      )
      .then((created) => {
        if (disposed) return created.dispose();
        handle = created;
        setStatus('ready');
      })
      .catch((error) => {
        console.warn('3D limit ring unavailable:', error);
        if (disposed) return;
        setStatus('error');
        setState(FINAL);
      });

    // Theme changes: the toggle edits <html>, the system setting fires a media event.
    const refresh = () => handle?.setColors(readColors());
    const observer = new MutationObserver(refresh);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
    const dark = matchMedia('(prefers-color-scheme: dark)');
    dark.addEventListener('change', refresh);

    return () => {
      disposed = true;
      observer.disconnect();
      dark.removeEventListener('change', refresh);
      handle?.dispose();
    };
  }, []);

  // Hairlines: agent → ring → each protocol. Measured from the layout, redrawn on resize.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const agent = agentRef.current;
      const visual = visualRef.current;
      const tiles = tilesRef.current;
      if (!agent || !visual || !tiles) return;
      const s = stage.getBoundingClientRect();
      const a = agent.getBoundingClientRect();
      const v = visual.getBoundingClientRect();
      // Side by side only on wide screens; stacked layouts draw no lines.
      if (a.right > v.left) return setLines({ width: 0, height: 0, paths: [] });
      const curve = (x1: number, y1: number, x2: number, y2: number) => {
        const k = (x2 - x1) * 0.5;
        return `M${x1},${y1} C${x1 + k},${y1} ${x2 - k},${y2} ${x2},${y2}`;
      };
      const midY = v.top + v.height / 2 - s.top;
      const ringLeft = v.left - s.left + v.width * 0.2;
      const ringRight = v.right - s.left - v.width * 0.2;
      const paths = [curve(a.right - s.left, a.top + a.height / 2 - s.top, ringLeft, midY)];
      for (const tile of Array.from(tiles.children)) {
        const t = tile.getBoundingClientRect();
        paths.push(curve(ringRight, midY, t.left - s.left, t.top + t.height / 2 - s.top));
      }
      setLines({ width: s.width, height: s.height, paths });
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(stage);
    return () => resize.disconnect();
  }, []);

  // The purchase the agent is on: the last one that has started.
  const current = state.statuses.reduce((found, s, i) => (s === 'pending' ? found : i), -1);
  const response = current >= 0 ? RESPONSE[state.statuses[current]] : undefined;

  return (
    <div ref={stageRef} {...stylex.props(styles.stage)}>
      {lines.paths.length ? (
        <svg aria-hidden width={lines.width} height={lines.height} {...stylex.props(styles.lines)}>
          {lines.paths.map((d, i) => (
            <path key={i} d={d} {...stylex.props(styles.line)} />
          ))}
        </svg>
      ) : null}

      {/* The agent and its steps. */}
      <div {...stylex.props(styles.left)}>
        <div ref={agentRef} {...stylex.props(styles.agentCard)}>
          <span aria-hidden {...stylex.props(styles.agentOrb)} />
          <span {...stylex.props(styles.agentText)}>
            <Text as="span" size="md" weight="medium" tone="strong">
              ChatGPT
            </Text>
            <span {...stylex.props(styles.mono)}>signed as chatgpt.com</span>
          </span>
        </div>
        <ol {...stylex.props(styles.steps)}>
          <Step label="found 3 products" status="paid" note="catalogue open" />
          {PURCHASES.map((purchase, i) => (
            <Step
              key={purchase.name}
              label={`buy ${SHORT_NAMES[i].toLowerCase()}, ${eur.format(purchase.amount)}`}
              status={state.statuses[i]}
            />
          ))}
        </ol>
      </div>

      {/* The person's monthly limit. */}
      <div {...stylex.props(styles.center)}>
        <div ref={visualRef} {...stylex.props(styles.visual)}>
          <div ref={canvasRef} {...stylex.props(styles.canvas, status === 'ready' && styles.canvasReady, status === 'error' && styles.hidden)} />
          <div aria-hidden {...stylex.props(styles.total)}>
            <span {...stylex.props(styles.totalValue)}>{eur.format(state.spent)}</span>
            <span {...stylex.props(styles.totalLabel)}>of {eur.format(LIMIT)} this month</span>
          </div>
        </div>
        <div aria-hidden {...stylex.props(styles.response)}>
          <span {...stylex.props(styles.prompt)}>POST</span>
          <span>/checkout</span>
          <span {...stylex.props(styles.strong)}>{current >= 0 ? eur.format(PURCHASES[current].amount) : '…'}</span>
          {response ? <span {...stylex.props(styles.code, tone[response.tone])}>{response.code}</span> : null}
        </div>
      </div>

      {/* What Openbuy reads. */}
      <ul ref={tilesRef} aria-label="Protocols Openbuy reads" {...stylex.props(styles.tiles)}>
        {protocols.map((p) => (
          <li key={p.name}>
            <a href={p.url} target="_blank" rel="noreferrer" {...stylex.props(styles.tile)}>
              <span {...stylex.props(styles.tileName)}>{p.name}</span>
              <span {...stylex.props(styles.tileBy)}>{p.by}</span>
            </a>
          </li>
        ))}
      </ul>

      {/* Hidden swatches: the scene reads their computed colors (tokens → WebGL). */}
      <div ref={probesRef} aria-hidden {...stylex.props(styles.probes)}>
        <span data-probe="track" {...stylex.props(probe.track)} />
        <span data-probe="tick" {...stylex.props(probe.tick)} />
        <span data-probe="spent" {...stylex.props(probe.spent)} />
        <span data-probe="waiting" {...stylex.props(probe.waiting)} />
        <span data-probe="blocked" {...stylex.props(probe.blocked)} />
        <span data-probe="agent" {...stylex.props(probe.agent)} />
        <span data-probe="bg" {...stylex.props(probe.bg)} />
      </div>
    </div>
  );
}

function Step({ label, status, note = NOTE[status] }: { label: string; status: PurchaseStatus; note?: string }) {
  const done = status === 'paid' || status === 'approved';
  return (
    <li {...stylex.props(styles.step, status === 'pending' && styles.stepPending)}>
      <span {...stylex.props(styles.stepLabel)}>{label}</span>
      <span {...stylex.props(styles.stepNote, done && tone.success, status === 'waiting' && tone.warning, status === 'blocked' && tone.danger)}>
        {done ? `✓ ${note}` : status === 'blocked' ? `✕ ${note}` : note}
      </span>
    </li>
  );
}

const fadeIn = stylex.keyframes({
  from: { opacity: 0, transform: 'scale(0.96)' },
  to: { opacity: 1, transform: 'scale(1)' },
});

const styles = stylex.create({
  stage: {
    position: 'relative',
    display: 'grid',
    gridTemplateColumns: {
      default: '1fr',
      [media.lg]: 'minmax(0, 300px) minmax(0, 1fr) minmax(0, 260px)',
    },
    alignItems: 'center',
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
  left: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    gap: space.lg,
    width: '100%',
    maxWidth: { default: '400px', [media.lg]: 'none' },
    justifySelf: 'center',
  },
  agentCard: {
    display: 'flex',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.xl,
    boxShadow: shadows.raised,
  },
  // The same blue as the agent orb on the ring.
  agentOrb: {
    flexShrink: 0,
    width: '36px',
    height: '36px',
    borderRadius: radii.full,
    backgroundColor: colors.accent,
    boxShadow: shadows.ring,
  },
  agentText: {
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
  },
  mono: {
    fontFamily: fonts.mono,
    fontSize: fontSizes.xs,
    color: colors.textSecondary,
  },
  steps: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.sm,
    paddingInline: space.xxs,
    listStyle: 'none',
  },
  step: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xxxs,
    fontFamily: fonts.mono,
    fontSize: fontSizes.label,
    color: colors.textSecondary,
    transitionProperty: 'opacity',
    transitionDuration: motion.durationBase,
  },
  stepPending: {
    opacity: 0.4,
  },
  stepLabel: {
    color: colors.text,
  },
  // Keeps its line when empty, so steps don't jump.
  stepNote: {
    minHeight: '1.5em',
    fontSize: fontSizes.xs,
    color: colors.textTertiary,
  },
  center: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: space.sm,
    minWidth: 0,
  },
  visual: {
    position: 'relative',
    width: '100%',
  },
  hidden: {
    display: 'none',
  },
  canvas: {
    width: '100%',
    height: { default: '240px', [media.sm]: '340px', [media.lg]: '400px' },
    opacity: 0,
    // The canvas takes focus for the arrow keys.
    outlineStyle: 'none',
    cursor: 'grab',
  },
  canvasReady: {
    opacity: 1,
    animationName: { default: fadeIn, [media.reducedMotion]: 'none' },
    animationDuration: '900ms',
    animationTimingFunction: motion.easeEmphasized,
  },
  // The running total sits in the middle of the ring.
  total: {
    position: 'absolute',
    inset: 0,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xxxs,
    pointerEvents: 'none',
  },
  totalValue: {
    fontSize: fontSizes.xxxl,
    fontWeight: fontWeights.display,
    letterSpacing: tracking.display,
    fontVariantNumeric: 'tabular-nums',
    color: colors.textStrong,
  },
  totalLabel: {
    fontSize: fontSizes.xs,
    color: colors.textTertiary,
  },
  response: {
    display: 'inline-flex',
    alignItems: 'baseline',
    gap: space.xs,
    paddingBlock: space.xs,
    paddingInline: space.md,
    fontFamily: fonts.mono,
    fontSize: fontSizes.label,
    fontVariantNumeric: 'tabular-nums',
    color: colors.textSecondary,
    backgroundColor: colors.surfaceRaised,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.lg,
  },
  prompt: {
    color: colors.textTertiary,
  },
  strong: {
    color: colors.textStrong,
  },
  code: {
    fontWeight: fontWeights.medium,
  },
  tiles: {
    position: 'relative',
    display: 'grid',
    gridTemplateColumns: { default: 'repeat(auto-fill, minmax(min(100%, 180px), 1fr))', [media.lg]: '1fr' },
    gap: space.xs,
    width: '100%',
    listStyle: 'none',
  },
  tile: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xxxs,
    paddingBlock: space.sm,
    paddingInline: space.md,
    textDecoration: 'none',
    backgroundColor: colors.surfaceRaised,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: { default: colors.border, ':hover': colors.borderStrong },
    borderRadius: radii.lg,
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: colors.focusRing,
    transitionProperty: 'border-color',
    transitionDuration: motion.durationFast,
  },
  tileName: {
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.medium,
    color: colors.textStrong,
  },
  tileBy: {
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
  warning: { color: colors.warning },
  danger: { color: colors.danger },
});

const probe = stylex.create({
  track: { color: colors.borderStrong },
  tick: { color: colors.textTertiary },
  spent: { color: colors.emphasis },
  waiting: { color: colors.warning },
  blocked: { color: colors.danger },
  agent: { color: colors.accent },
  bg: { color: colors.bg },
});
