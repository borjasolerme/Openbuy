'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import * as stylex from '@stylexjs/stylex';
import { currentOutcome, type Attempt, type Outcome } from '@/lib/attempts';
import { colors, hues, media } from '@/styles/tokens.stylex';
import type { GlobeColors, GlobeHandle, LatLon } from './globeScene';

const REPLAY_COUNT = 14; // recent attempts replayed as arcs on first load
const REPLAY_STAGGER_MS = 420;

export type GlobeProps = {
  store: LatLon;
  /** Newest first. New ids launch arcs; all of them set the country glow. */
  attempts: Attempt[];
  xstyle?: stylex.StyleXStyles;
};

/**
 * 3D globe of a store's attempts (three.js, loaded on the client only).
 * Colors come from design tokens, so it follows the light/dark theme.
 */
export function Globe({ store, attempts, xstyle }: GlobeProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const probesRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<GlobeHandle | null>(null);
  const seenRef = useRef<Set<string> | null>(null);
  const attemptsRef = useRef(attempts);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  // Latest attempts for the async scene setup below (declared first: runs first).
  useEffect(() => {
    attemptsRef.current = attempts;
  }, [attempts]);

  // Mount the scene once per store location.
  useEffect(() => {
    const container = containerRef.current;
    const probes = probesRef.current;
    if (!container || !probes) return;
    let disposed = false;

    const readColors = (): GlobeColors => {
      const get = (key: string) => getComputedStyle(probes.querySelector(`[data-probe="${key}"]`)!).color;
      return {
        ocean: get('ocean'),
        rim: get('rim'),
        dot: get('dot'),
        highlight: get('highlight'),
        store: get('store'),
        outcomes: { paid: get('paid'), needs_approval: get('needs_approval'), blocked: get('blocked'), rejected: get('rejected') },
      };
    };

    import('./globeScene')
      .then(({ createGlobe }) =>
        createGlobe(container, {
          store,
          colors: readColors(),
          reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          mapUrl: '/globe/countries.png',
          countriesUrl: '/globe/countries.json',
        }),
      )
      .then((handle) => {
        if (disposed) return handle.dispose();
        handleRef.current = handle;
        seenRef.current = null; // replay history into the fresh scene
        syncGlobe(handle, attemptsRef.current, seenRef);
        setStatus('ready');
      })
      .catch((err) => {
        console.warn('Globe unavailable:', err);
        if (!disposed) setStatus('error');
      });

    // Theme changes: the toggle edits <html>, the system setting fires a media event.
    const refreshColors = () => handleRef.current?.setColors(readColors());
    const observer = new MutationObserver(refreshColors);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] });
    const dark = matchMedia('(prefers-color-scheme: dark)');
    dark.addEventListener('change', refreshColors);

    return () => {
      disposed = true;
      observer.disconnect();
      dark.removeEventListener('change', refreshColors);
      handleRef.current?.dispose();
      handleRef.current = null;
    };
  }, [store]);

  // Feed new attempts into the running scene.
  useEffect(() => {
    if (handleRef.current) syncGlobe(handleRef.current, attempts, seenRef);
  }, [attempts]);

  return (
    <div {...stylex.props(styles.root, xstyle)}>
      <div ref={containerRef} {...stylex.props(styles.canvas, status === 'ready' && styles.canvasReady)} />
      {status === 'error' ? (
        <p {...stylex.props(styles.message)}>The 3D globe needs WebGL, which isn&apos;t available here.</p>
      ) : null}
      {/* Hidden swatches: the scene reads their computed colors (tokens → WebGL). */}
      <div ref={probesRef} aria-hidden {...stylex.props(styles.probes)}>
        <span data-probe="ocean" {...stylex.props(probe.ocean)} />
        <span data-probe="rim" {...stylex.props(probe.rim)} />
        <span data-probe="dot" {...stylex.props(probe.dot)} />
        <span data-probe="highlight" {...stylex.props(probe.highlight)} />
        <span data-probe="store" {...stylex.props(probe.store)} />
        {(['paid', 'needs_approval', 'blocked', 'rejected'] satisfies Outcome[]).map((o) => (
          <span key={o} data-probe={o} {...stylex.props(probe[o])} />
        ))}
      </div>
    </div>
  );
}

/**
 * Pushes attempts into the scene: country glow for all, and an arc for each
 * attempt in each state it goes through. A purchase waiting for the person's
 * OK flies once in the "needs OK" color, and again in the final color when
 * the answer arrives (paid, or refused).
 */
function syncGlobe(handle: GlobeHandle, list: Attempt[], seenRef: RefObject<Set<string> | null>) {
  const counts: Record<string, number> = {};
  for (const a of list) counts[a.from.country] = (counts[a.from.country] ?? 0) + 1;
  handle.setCountryActivity(counts);

  const stateOf = (a: Attempt) => `${a.id}:${currentOutcome(a)}`;
  const toArc = (a: Attempt) => ({ id: stateOf(a), from: a.from, outcome: currentOutcome(a), country: a.from.country });
  const seen = seenRef.current;
  if (!seen) {
    // First data: replay the most recent attempts, oldest first.
    if (list.length === 0) return; // wait for data before marking history as seen
    seenRef.current = new Set(list.map(stateOf));
    handle.addArcs(list.slice(0, REPLAY_COUNT).reverse().map(toArc), REPLAY_STAGGER_MS);
    return;
  }
  const fresh = list.filter((a) => !seen.has(stateOf(a)));
  for (const a of fresh) seen.add(stateOf(a));
  // A live attempt: turn the globe to face it, so its arc is in view as it flies.
  if (fresh.length) handle.addArcs(fresh.reverse().map(toArc), 180, true);
}

const fadeIn = stylex.keyframes({
  from: { opacity: 0, transform: 'scale(0.97)' },
  to: { opacity: 1, transform: 'scale(1)' },
});

const styles = stylex.create({
  root: {
    position: 'relative',
    width: '100%',
    height: { default: '380px', [media.md]: '540px' },
  },
  canvas: {
    position: 'absolute',
    inset: 0,
    opacity: 0,
  },
  canvasReady: {
    opacity: 1,
    animationName: { default: fadeIn, [media.reducedMotion]: 'none' },
    animationDuration: '900ms',
    animationTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
  },
  message: {
    position: 'absolute',
    inset: 0,
    display: 'grid',
    placeItems: 'center',
    padding: '24px',
    textAlign: 'center',
    color: colors.textSecondary,
  },
  probes: {
    position: 'absolute',
    width: 0,
    height: 0,
    overflow: 'hidden',
    pointerEvents: 'none',
  },
});

// Token → color for the scene. Change globe colors here, not in the shader.
const probe = stylex.create({
  ocean: { color: colors.surface },
  rim: { color: colors.borderStrong },
  dot: { color: colors.textTertiary },
  highlight: { color: hues.apricot },
  store: { color: colors.textStrong },
  paid: { color: colors.success },
  needs_approval: { color: colors.warning },
  blocked: { color: colors.danger },
  rejected: { color: colors.textSecondary },
});
