'use client';

import { useEffect, useState, type ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { CodeBlock, Stack, Text } from '@/components/ui';
import { InstallCommand } from '@/components/home/InstallCommand';
import type { ConnectionStatus } from '@/lib/platform';
import { envSnippet, INSTALL_SNIPPET, SDK_REPO_URL, setupSnippet } from '@/lib/sdk-snippets';
import { colors, fontSizes, fontWeights, media, radii, shadows, space } from '@/styles/tokens.stylex';
import { useAccount } from './AccountContext';
import { ApiKey, maskedKey } from './ApiKey';
import { useAttempts } from './AttemptsContext';

const POLL_MS = 5_000;
const OPEN_KEY = 'openbuy.getStarted.open';

type StepId = 'key' | 'sdk' | 'request';

/**
 * A panel in the corner of the dashboard, until the store's SDK reports a
 * first request: create a key, add the SDK, send a request. Each step is
 * marked done from real state (a key exists, the SDK read the guardrails).
 * Collapses to a small button; the choice is remembered in this browser.
 */
export function GetStarted() {
  const { attempts } = useAttempts();
  const { keyHint, newKey, headers } = useAccount();
  const [connection, setConnection] = useState<ConnectionStatus>({});
  const [endpoint, setEndpoint] = useState('https://www.openbuy.dev');
  const [open, setOpen] = useState(true);
  const [step, setStep] = useState<StepId | null>(null);

  const hasKey = Boolean(keyHint);
  const connected = Boolean(connection.lastPolicyReadAt);
  const doneCount = Number(hasKey) + Number(connected);
  // A key just created stays on screen (it is shown once) until the person moves on.
  const current: StepId = !hasKey || newKey ? 'key' : !connected ? 'sdk' : 'request';
  const shown = step ?? current;
  const hidden = attempts === null || attempts.length > 0;

  useEffect(() => {
    // Values only the browser knows: this site's address, and the remembered open state.
    /* eslint-disable react-hooks/set-state-in-effect -- read once after mount */
    setEndpoint(window.location.origin);
    try {
      if (window.localStorage.getItem(OPEN_KEY) === 'false') setOpen(false);
    } catch {
      // storage blocked: start open
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (hidden) return;
    let stopped = false;
    const load = async () => {
      const response = await fetch('/api/v1/account', { headers, cache: 'no-store' }).catch(() => null);
      if (response?.ok && !stopped) setConnection(((await response.json()) as { connection: ConnectionStatus }).connection);
    };
    void load();
    const timer = setInterval(() => void load(), POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [headers, hidden]);

  if (hidden) return null;

  const toggle = (next: boolean) => {
    setOpen(next);
    try {
      window.localStorage.setItem(OPEN_KEY, String(next));
    } catch {
      // storage blocked: the panel just won't remember
    }
  };

  if (!open) {
    return (
      <button type="button" onClick={() => toggle(true)} {...stylex.props(styles.pill)}>
        Connect your checkout
        <span {...stylex.props(styles.count)}>{doneCount} of 3</span>
      </button>
    );
  }

  return (
    <section aria-label="Connect your checkout" {...stylex.props(styles.panel)}>
      <header {...stylex.props(styles.header)}>
        <Stack gap="xxs">
          <Text weight="medium">Connect your checkout</Text>
          <Text size="xs" tone="tertiary">
            {doneCount} of 3 done. Purchases show up here once your server runs the SDK.
          </Text>
        </Stack>
        <button type="button" aria-label="Minimize" onClick={() => toggle(false)} {...stylex.props(styles.close)}>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden>
            <path d="M3.5 8h9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <ol {...stylex.props(styles.steps)}>
        <Step number={1} title="Create an API key" done={hasKey} expanded={shown === 'key'} onToggle={() => setStep('key')}>
          <ApiKey />
        </Step>

        <Step number={2} title="Add the SDK to your server" done={connected} expanded={shown === 'sdk'} onToggle={() => setStep('sdk')}>
          <InstallCommand command={INSTALL_SNIPPET} />
          <CodeBlock label="Environment variable">{envSnippet(newKey ?? (keyHint ? maskedKey(keyHint) : 'ob_live_…'))}</CodeBlock>
          <CodeBlock label="Client setup">{setupSnippet(endpoint)}</CodeBlock>
          <Text size="xs" tone="secondary">
            Then call <code>openbuy.evaluate(request, {'{ amount }'})</code> in your checkout. The{' '}
            <a href="#sdk" {...stylex.props(styles.link)}>
              SDK tab
            </a>{' '}
            has the full handler, and the{' '}
            <a href={SDK_REPO_URL} target="_blank" rel="noreferrer" {...stylex.props(styles.link)}>
              documentation
            </a>{' '}
            every option.
          </Text>
        </Step>

        <Step number={3} title="Send a first request" done={false} expanded={shown === 'request'} onToggle={() => setStep('request')}>
          <Text size="xs" tone={connected ? 'success' : 'secondary'} role="status">
            {connected
              ? 'The SDK on your server is connected. Waiting for its first agent request.'
              : 'Waiting for the SDK on your server to connect. It reads your guardrails when it starts.'}
          </Text>
        </Step>
      </ol>
    </section>
  );
}

function Step({
  number,
  title,
  done,
  expanded,
  onToggle,
  children,
}: {
  number: number;
  title: string;
  done: boolean;
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const id = `get-started-${number}`;
  return (
    <li {...stylex.props(styles.step)}>
      <button type="button" aria-expanded={expanded} aria-controls={id} onClick={onToggle} {...stylex.props(styles.stepHead)}>
        <span {...stylex.props(styles.marker, done && styles.markerDone)} aria-hidden>
          {done ? (
            <svg viewBox="0 0 16 16" width="11" height="11">
              <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            number
          )}
        </span>
        <span {...stylex.props(styles.stepTitle, done && styles.stepTitleDone)}>
          {title}
          {done ? <span {...stylex.props(styles.srOnly)}> (done)</span> : null}
        </span>
      </button>
      {expanded ? (
        <div id={id} {...stylex.props(styles.stepBody)}>
          {children}
        </div>
      ) : null}
    </li>
  );
}

const styles = stylex.create({
  panel: {
    position: 'fixed',
    zIndex: 40,
    // A sheet along the bottom on phones; a 440px panel in the corner from 640px.
    left: { default: space.sm, [media.sm]: 'auto' },
    right: { default: space.sm, [media.sm]: space.lg },
    bottom: { default: space.sm, [media.sm]: space.lg },
    width: { default: 'auto', [media.sm]: '440px' },
    maxHeight: 'calc(100dvh - 96px)',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: space.md,
    padding: space.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.lg,
    boxShadow: shadows.menu,
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: space.sm,
  },
  close: {
    display: 'grid',
    placeItems: 'center',
    flexShrink: 0,
    width: '28px',
    height: '28px',
    padding: 0,
    color: colors.textSecondary,
    backgroundColor: { default: 'transparent', ':hover': colors.surface },
    borderWidth: 0,
    borderRadius: radii.md,
    cursor: 'pointer',
  },
  pill: {
    position: 'fixed',
    zIndex: 40,
    right: { default: space.sm, [media.sm]: space.lg },
    bottom: { default: space.sm, [media.sm]: space.lg },
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.xs,
    height: '40px',
    paddingInline: space.md,
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.medium,
    color: colors.text,
    backgroundColor: colors.surfaceRaised,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.full,
    boxShadow: shadows.menu,
    cursor: 'pointer',
  },
  count: {
    color: colors.textSecondary,
    fontVariantNumeric: 'tabular-nums',
  },
  steps: {
    listStyle: 'none',
    margin: 0,
    padding: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: space.xxs,
  },
  step: {
    display: 'flex',
    flexDirection: 'column',
  },
  stepHead: {
    display: 'flex',
    alignItems: 'center',
    gap: space.sm,
    width: '100%',
    paddingBlock: space.xs,
    paddingInline: 0,
    textAlign: 'start',
    color: colors.text,
    backgroundColor: 'transparent',
    borderWidth: 0,
    cursor: 'pointer',
  },
  marker: {
    display: 'grid',
    placeItems: 'center',
    flexShrink: 0,
    width: '22px',
    height: '22px',
    borderRadius: radii.full,
    fontSize: fontSizes.xs,
    fontWeight: fontWeights.medium,
    color: colors.textSecondary,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.borderStrong,
  },
  markerDone: {
    color: colors.bg,
    backgroundColor: colors.success,
    borderColor: colors.success,
  },
  stepTitle: {
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.medium,
  },
  stepTitleDone: {
    color: colors.textSecondary,
  },
  stepBody: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.sm,
    minWidth: 0,
    paddingBottom: space.sm,
    paddingInlineStart: '34px',
  },
  link: {
    color: colors.text,
    textDecoration: 'underline',
    textDecorationColor: colors.borderStrong,
    textUnderlineOffset: '3px',
  },
  srOnly: {
    position: 'absolute',
    width: '1px',
    height: '1px',
    overflow: 'hidden',
    clip: 'rect(0 0 0 0)',
    whiteSpace: 'nowrap',
  },
});
