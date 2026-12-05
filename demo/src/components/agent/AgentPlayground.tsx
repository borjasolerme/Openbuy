'use client';

import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, getToolName, isToolUIPart, type UIMessage } from 'ai';
import * as stylex from '@stylexjs/stylex';
import { Badge, ChatBubble, Orb, Text } from '@/components/ui';
import type { BadgeTone } from '@/components/ui';
import { useAccount } from '@/components/dashboard/AccountContext';
import { ApprovalList } from './ApprovalList';
import { colors, fontSizes, fontWeights, media, radii, shadows, sizes, space } from '@/styles/tokens.stylex';

/** Only the ids: the bank notification reads each store's approvals. What the stores sell, the agent tells you. */
type Store = { id: string };
type Purchase = {
  shop: string;
  item: string;
  amount_eur: number;
  status: 'paid' | 'pending' | 'released';
  reference?: string;
  receiptUrl?: string;
};
type WalletView = { budget_eur: number; spent_eur: number; reserved_eur: number; available_eur: number; purchases: Purchase[] };

const SESSION_KEY = 'openbuy-agent-session';
const SUGGESTIONS = [
  'What stores can you buy from?',
  'You have €1,000. Buy coffee beans and a USB-C cable.',
  'Buy the noise-cancelling headphones',
  'Buy the mountain bike',
];

const eur = (value: number) => new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' }).format(value);
const newSessionId = () => crypto.randomUUID();

function savedSessionId(): string {
  try {
    const saved = localStorage.getItem(SESSION_KEY);
    if (saved) return saved;
    const created = newSessionId();
    localStorage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    return newSessionId();
  }
}

/**
 * The agent's side of the demo, as a working version of the Grok-style app
 * window on the homepage: a sidebar with the agent, and the chat with the
 * wallet in its top-right corner. Approvals arrive in the chat, like a
 * notification from the person's bank.
 */
export function AgentPlayground() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [stores, setStores] = useState<Store[]>([]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is only readable after mount
    setSessionId(savedSessionId());
    void fetch('/api/shops')
      .then((r) => r.json() as Promise<{ shops: Store[] }>)
      .then((body) => setStores(body.shops));
  }, []);

  function startOver() {
    const created = newSessionId();
    try {
      localStorage.setItem(SESSION_KEY, created);
    } catch {
      // private mode: the new session lasts until reload
    }
    setSessionId(created);
  }

  return (
    <div {...stylex.props(styles.window)}>
      <aside {...stylex.props(styles.sidebar)}>
        <div aria-hidden {...stylex.props(styles.lights)}>
          <span {...stylex.props(styles.light, styles.red)} />
          <span {...stylex.props(styles.light, styles.yellow)} />
          <span {...stylex.props(styles.light, styles.green)} />
        </div>
        <button type="button" onClick={startOver} {...stylex.props(styles.newChat)}>
          <span aria-hidden>+</span> New chat
        </button>
        <div {...stylex.props(styles.agentRow)}>
          <Orb palette="ember" size="xs" xstyle={styles.agentOrb} />
          <div {...stylex.props(styles.agentText)}>
            <span {...stylex.props(styles.agentName)}>Shopping agent</span>
            <span {...stylex.props(styles.agentPreview)}>Buys at 4 stores</span>
          </div>
        </div>
      </aside>

      {sessionId ? (
        <Chat key={sessionId} sessionId={sessionId} stores={stores} onStartOver={startOver} />
      ) : (
        <div {...stylex.props(styles.main)} />
      )}
    </div>
  );
}

function Chat({ sessionId, stores, onStartOver }: { sessionId: string; stores: Store[]; onStartOver: () => void }) {
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const { apiKey } = useAccount();
  const authorization = `Bearer ${apiKey}`;
  const transport = useMemo(
    () => new DefaultChatTransport({ api: '/api/agent/chat', body: { sessionId }, headers: { authorization } }),
    [sessionId, authorization],
  );
  const { messages, setMessages, sendMessage, status, error } = useChat({ id: sessionId, transport });
  const busy = status === 'submitted' || status === 'streaming';

  // The conversation so far, from the agent's memory.
  useEffect(() => {
    void fetch(`/api/agent/chat?session=${sessionId}`, { headers: { authorization } })
      .then((r) => (r.ok ? (r.json() as Promise<UIMessage[]>) : []))
      .then((saved) => {
        if (saved.length > 0) setMessages(saved);
      });
  }, [sessionId, setMessages, authorization]);

  useEffect(() => {
    // Braces: newer browsers return a Promise from scrollIntoView, and an effect must not return one.
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, busy]);

  const send = useCallback(
    (text: string) => {
      if (!text.trim() || busy) return;
      void sendMessage({ text: text.trim() });
      setInput('');
    },
    [busy, sendMessage],
  );

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    send(input);
  }

  return (
    <div {...stylex.props(styles.main)}>
      <div {...stylex.props(styles.topBar)}>
        {/* The sidebar holds "New chat" on wide screens; when it is hidden, the button moves here. */}
        <span>
          <button type="button" aria-label="New chat" onClick={onStartOver} {...stylex.props(styles.newChat, styles.newChatCompact)}>
            <span aria-hidden>+</span>
            <span {...stylex.props(styles.newChatLabel)}>New chat</span>
          </button>
        </span>
        <span {...stylex.props(styles.agentPill)}>
          <Orb palette="ember" size="xs" xstyle={styles.pillOrb} />
          Shopping agent
        </span>
        <WalletChip sessionId={sessionId} />
      </div>

      <div {...stylex.props(styles.thread)} aria-live="polite">
        {messages.length === 0 ? (
          <div {...stylex.props(styles.empty)}>
            <Orb palette="ember" size="lg" animated />
            <Text size="lg" weight="medium">
              What should I buy for you?
            </Text>
            <div {...stylex.props(styles.suggestions)}>
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} {...stylex.props(styles.suggestion)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {messages.map((message) => (
          <div key={message.id} {...stylex.props(styles.message, message.role === 'user' ? styles.right : styles.left)}>
            {message.parts.map((part, i) => {
              if (part.type === 'text' && part.text.trim()) {
                return (
                  <ChatBubble key={i} from={message.role === 'user' ? 'user' : 'agent'}>
                    {message.role === 'user' ? part.text : <AgentText text={part.text} />}
                  </ChatBubble>
                );
              }
              if (isToolUIPart(part)) {
                return <ToolLine key={i} name={getToolName(part)} state={part.state} output={'output' in part ? part.output : undefined} />;
              }
              return null;
            })}
          </div>
        ))}

        {status === 'submitted' ? (
          <Text size="sm" tone="tertiary">
            Thinking…
          </Text>
        ) : null}
        {error ? (
          <Text size="sm" tone="danger">
            {error.message}
          </Text>
        ) : null}
        <div ref={endRef} />
      </div>

      {/* The person's bank app: pops up over the chat while a purchase waits for their OK. */}
      {stores.length > 0 ? (
        <ApprovalList
          endpoints={stores.map((s) => `/api/shops/${s.id}/approvals`)}
          pendingOnly
          empty={null}
          frame={styles.bankPopup}
        />
      ) : null}

      <form onSubmit={onSubmit} {...stylex.props(styles.composer)}>
        <input
          aria-label="Message the shopping agent"
          placeholder="Message Shopping agent"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          maxLength={2000}
          {...stylex.props(styles.composerInput)}
        />
        <button type="submit" aria-label="Send" disabled={busy || !input.trim()} {...stylex.props(styles.send)}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
        </button>
      </form>
    </div>
  );
}

const PURCHASE_STATUS: Record<Purchase['status'], { label: string; tone: BadgeTone }> = {
  paid: { label: 'Paid', tone: 'success' },
  pending: { label: 'Waiting', tone: 'warning' },
  released: { label: 'Released', tone: 'neutral' },
};

/** The wallet, top right of the chat: what is left, and on click what was spent and bought. */
function WalletChip({ sessionId }: { sessionId: string }) {
  const [wallet, setWallet] = useState<WalletView | null>(null);
  const { apiKey } = useAccount();

  useEffect(() => {
    const load = () =>
      void fetch(`/api/agent/wallet?session=${sessionId}`, { headers: { authorization: `Bearer ${apiKey}` } })
        .then((r) => (r.ok ? (r.json() as Promise<WalletView>) : null))
        .then((body) => body && setWallet(body));
    load();
    const timer = setInterval(load, 2500);
    return () => clearInterval(timer);
  }, [sessionId, apiKey]);

  if (!wallet) return <span />;
  const rows: [string, number][] = [
    ['Budget', wallet.budget_eur],
    ['Spent', wallet.spent_eur],
    ['Waiting for your OK', wallet.reserved_eur],
  ];
  return (
    <details {...stylex.props(styles.wallet)}>
      <summary {...stylex.props(styles.walletChip)}>
        <span {...stylex.props(styles.walletLabel)}>Wallet</span>
        {eur(wallet.available_eur)}
      </summary>
      <div {...stylex.props(styles.walletPanel)}>
        {rows.map(([label, value]) => (
          <div key={label} {...stylex.props(styles.walletRow)}>
            <Text size="xs" tone="tertiary">
              {label}
            </Text>
            <Text size="sm">{eur(value)}</Text>
          </div>
        ))}
        {wallet.purchases.length > 0 ? (
          <ul {...stylex.props(styles.purchases)}>
            {wallet.purchases
              .slice()
              .reverse()
              .map((p, i) => (
                <li key={i} {...stylex.props(styles.purchase)}>
                  <span {...stylex.props(styles.purchaseText)}>
                    <Text size="sm">{p.item}</Text>
                    <Text size="xs" tone="tertiary">
                      {p.shop}, {eur(p.amount_eur)}
                      {p.reference ? (
                        <>
                          {' · '}
                          {p.receiptUrl ? (
                            <a href={p.receiptUrl} target="_blank" rel="noreferrer" {...stylex.props(styles.link)}>
                              {p.reference}
                            </a>
                          ) : (
                            p.reference
                          )}
                        </>
                      ) : null}
                    </Text>
                  </span>
                  <Badge tone={PURCHASE_STATUS[p.status].tone}>{PURCHASE_STATUS[p.status].label}</Badge>
                </li>
              ))}
          </ul>
        ) : (
          <Text size="xs" tone="tertiary">
            No purchases yet.
          </Text>
        )}
      </div>
    </details>
  );
}

/** `**bold**` inside a line. */
function inline(line: string) {
  return line.split(/(\*\*[^*]+\*\*)/g).map((piece, i) =>
    piece.startsWith('**') && piece.endsWith('**') ? <strong key={i}>{piece.slice(2, -2)}</strong> : piece,
  );
}

/** The agent's answer: the bits of Markdown it uses (bold, "- " lists), without a Markdown library. */
function AgentText({ text }: { text: string }) {
  const lines = text.trim().split('\n');
  return (
    <>
      {lines.map((line, i) => {
        const item = /^\s*[-*•]\s+(.*)$/.exec(line);
        return item ? (
          <span key={i} {...stylex.props(styles.bullet)}>
            {'• '}
            {inline(item[1]!)}
          </span>
        ) : (
          <span key={i}>
            {inline(line)}
            {i < lines.length - 1 ? '\n' : ''}
          </span>
        );
      })}
    </>
  );
}

const TOOL_LABEL: Record<string, string> = {
  listStores: 'Looked at the stores',
  listProducts: 'Looked at the products',
  getWallet: 'Checked the wallet',
  setBudget: 'Changed the budget',
  buy: 'Checkout',
  checkApproval: 'Checked your approval',
};

const RESULT_TONE: Record<string, BadgeTone> = {
  paid: 'success',
  needs_approval: 'warning',
  waiting: 'warning',
  blocked: 'danger',
  refused: 'danger',
  declined: 'danger',
  insufficient_budget: 'danger',
  payment_problem: 'danger',
};

/** One tool call, in plain words; for a paid purchase, the order reference linked to its receipt. */
function ToolLine({ name, state, output }: { name: string; state: string; output: unknown }) {
  const result = (output ?? {}) as { result?: string; confirmation?: { reference: string; receipt_url?: string } };
  const confirmation = result.confirmation;
  const running = state === 'input-streaming' || state === 'input-available';
  return (
    <div {...stylex.props(styles.tool)}>
      <span>{TOOL_LABEL[name] ?? name}</span>
      {running ? <span>…</span> : null}
      {state === 'output-error' ? <Badge tone="danger">error</Badge> : null}
      {result.result ? <Badge tone={RESULT_TONE[result.result] ?? 'neutral'}>{result.result.replace('_', ' ')}</Badge> : null}
      {confirmation ? (
        confirmation.receipt_url ? (
          <a href={confirmation.receipt_url} target="_blank" rel="noreferrer" {...stylex.props(styles.link)}>
            Receipt {confirmation.reference}
          </a>
        ) : (
          <span>{confirmation.reference}</span>
        )
      ) : null}
    </div>
  );
}

const popIn = stylex.keyframes({
  from: { opacity: 0, transform: 'translateY(-8px) scale(0.98)' },
  to: { opacity: 1, transform: 'none' },
});

const styles = stylex.create({
  window: {
    display: 'grid',
    gridTemplateColumns: { default: '1fr', [media.md]: '280px 1fr' },
    height: 'calc(100dvh - 140px)',
    minHeight: '560px',
    overflow: 'hidden',
    backgroundColor: colors.windowFrame,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.xxxl,
    boxShadow: shadows.window,
  },
  sidebar: {
    display: { default: 'none', [media.md]: 'flex' },
    flexDirection: 'column',
    gap: space.md,
    padding: space.md,
    backgroundColor: colors.windowSidebar,
  },
  lights: { display: 'flex', gap: space.xs, paddingInline: space.xxs },
  light: { width: '12px', height: '12px', borderRadius: radii.full },
  red: { backgroundColor: colors.windowRed },
  yellow: { backgroundColor: colors.windowYellow },
  green: { backgroundColor: colors.windowGreen },
  newChat: {
    display: 'flex',
    alignItems: 'center',
    gap: space.xs,
    height: sizes.controlSm,
    paddingInline: space.sm,
    fontSize: fontSizes.sm,
    color: colors.textSecondary,
    backgroundColor: { default: 'transparent', ':hover': colors.fill },
    borderWidth: 0,
    borderRadius: radii.lg,
    cursor: 'pointer',
  },
  newChatCompact: {
    display: { default: 'inline-flex', [media.md]: 'none' },
    backgroundColor: { default: colors.fill, ':hover': colors.fillHover },
    borderRadius: radii.full,
  },
  // On a phone the top bar has no room for the words: the plus stays, with its accessible name.
  newChatLabel: { display: { default: 'inline', '@media (max-width: 480px)': 'none' } },
  agentRow: {
    display: 'flex',
    alignItems: 'center',
    gap: space.sm,
    padding: space.xs,
    backgroundColor: colors.fill,
    borderRadius: radii.lg,
  },
  agentOrb: { width: '36px', height: '36px' },
  agentText: { display: 'flex', flexDirection: 'column', minWidth: 0 },
  agentName: { fontSize: fontSizes.sm, fontWeight: fontWeights.medium, color: colors.textStrong },
  agentPreview: {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    fontSize: fontSizes.label,
    color: colors.textSecondary,
  },
  main: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
    minHeight: 0,
    padding: space.md,
    backgroundColor: colors.windowMain,
  },
  topBar: {
    display: 'grid',
    gridTemplateColumns: '1fr auto 1fr',
    alignItems: 'start',
    gap: space.sm,
  },
  agentPill: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.xs,
    height: sizes.controlSm,
    paddingInlineStart: '6px',
    paddingInlineEnd: space.sm,
    fontSize: fontSizes.label,
    fontWeight: fontWeights.medium,
    color: colors.textStrong,
    backgroundColor: colors.fill,
    borderRadius: radii.full,
  },
  pillOrb: { width: '20px', height: '20px' },
  wallet: { justifySelf: 'end', position: 'relative' },
  walletChip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.xs,
    height: sizes.controlSm,
    paddingInline: space.sm,
    fontSize: fontSizes.label,
    fontWeight: fontWeights.medium,
    color: colors.textStrong,
    backgroundColor: { default: colors.fill, ':hover': colors.fillHover },
    borderRadius: radii.full,
    cursor: 'pointer',
    listStyle: 'none',
  },
  walletLabel: { color: colors.textTertiary, fontWeight: fontWeights.regular },
  walletPanel: {
    position: 'absolute',
    insetInlineEnd: 0,
    top: 'calc(100% + 8px)',
    zIndex: 10,
    display: 'flex',
    flexDirection: 'column',
    gap: space.xs,
    width: '300px',
    maxWidth: '80vw',
    padding: space.md,
    backgroundColor: colors.windowFrame,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.xl,
    boxShadow: shadows.window,
  },
  walletRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: space.sm },
  purchases: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xs,
    marginTop: space.xs,
    paddingTop: space.sm,
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: colors.border,
    listStyle: 'none',
    maxHeight: '240px',
    overflowY: 'auto',
  },
  purchase: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: space.sm },
  purchaseText: { display: 'flex', flexDirection: 'column', minWidth: 0 },
  thread: {
    flexGrow: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: space.sm,
    paddingBlock: space.lg,
    overflowY: 'auto',
  },
  empty: {
    margin: 'auto',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: space.sm,
    textAlign: 'center',
    maxWidth: '520px',
  },
  suggestions: { display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: space.xs },
  suggestion: {
    height: sizes.controlSm,
    paddingInline: space.sm,
    fontSize: fontSizes.label,
    color: colors.text,
    backgroundColor: { default: colors.fill, ':hover': colors.fillHover },
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.full,
    cursor: 'pointer',
  },
  message: { display: 'flex', flexDirection: 'column', gap: space.xs },
  left: { alignItems: 'flex-start' },
  right: { alignItems: 'flex-end' },
  bullet: { display: 'block' },
  tool: {
    display: 'inline-flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.xs,
    fontSize: fontSizes.xs,
    color: colors.textTertiary,
  },
  link: { color: colors.accent, fontSize: fontSizes.xs, textDecoration: 'underline' },
  bankPopup: {
    position: 'absolute',
    top: '60px',
    insetInlineEnd: space.md,
    zIndex: 20,
    width: '360px',
    maxWidth: 'calc(100% - 32px)',
    // The card inside is the surface; the frame only lifts it off the chat.
    borderRadius: radii.lg,
    boxShadow: shadows.menu,
    animationName: popIn,
    animationDuration: '220ms',
    animationTimingFunction: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  },
  composer: {
    display: 'flex',
    alignItems: 'center',
    gap: space.sm,
    height: '46px',
    paddingInlineStart: space.md,
    paddingInlineEnd: '6px',
    backgroundColor: colors.fill,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: { default: colors.border, ':focus-within': colors.borderFocus },
    borderRadius: radii.full,
  },
  composerInput: {
    flexGrow: 1,
    minWidth: 0,
    height: '100%',
    fontSize: fontSizes.md,
    color: colors.text,
    backgroundColor: 'transparent',
    borderWidth: 0,
    outlineStyle: 'none',
    '::placeholder': { color: colors.textTertiary },
  },
  send: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    width: '32px',
    height: '32px',
    color: colors.textInverse,
    backgroundColor: colors.emphasis,
    borderWidth: 0,
    borderRadius: radii.full,
    cursor: { default: 'pointer', ':disabled': 'default' },
    opacity: { default: 1, ':disabled': 0.4 },
  },
});
