'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Badge, Button, Code, Eyebrow, Heading, Stack, Tag, Text } from '@/components/ui';
import type { BadgeTone } from '@/components/ui';
import { APPROVAL_LABEL, CHECK_LABEL, OUTCOME_LABEL, type ApprovalStatus, type Outcome } from '@/lib/attempts';
import { isPaid, type PaymentDetail } from '@/lib/payment-details';
import { formatEur } from '@/lib/products';
import { colors, fonts, fontSizes, fontWeights, media, radii, shadows, space } from '@/styles/tokens.stylex';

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

const regionNames = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
const countryName = (code: string) => {
  try {
    return regionNames?.of(code) ?? code;
  } catch {
    return code;
  }
};
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' });

/**
 * Details of one payment attempt, in a modal dialog: who it was for, which
 * agent made it, why it was decided that way, and the signed receipt.
 * Pass `null` to close. Esc, the close button or a click outside also close it.
 */
export function PaymentDetails({ payment, onClose }: { payment: PaymentDetail | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (payment && !dialog.open) dialog.showModal();
    if (!payment && dialog.open) dialog.close();
  }, [payment]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="payment-title"
      onClose={onClose}
      // A click on the backdrop lands on the dialog itself, not on its content.
      onClick={(event) => event.target === event.currentTarget && ref.current?.close()}
      {...stylex.props(styles.dialog)}
    >
      {payment ? <Body payment={payment} close={() => ref.current?.close()} /> : null}
    </dialog>
  );
}

function Body({ payment, close }: { payment: PaymentDetail; close: () => void }) {
  const p = payment;
  return (
    <div {...stylex.props(styles.body)}>
      <div {...stylex.props(styles.header)}>
        <Stack gap="xxs">
          <Eyebrow>Payment</Eyebrow>
          <Heading level={2} size="xl" id="payment-title">
            {p.amount === undefined ? p.productName : formatEur(p.amount)}
          </Heading>
          {p.amount === undefined ? null : (
            <Text size="sm" tone="secondary">
              {p.productName}
            </Text>
          )}
        </Stack>
        <Button variant="ghost" size="sm" onClick={close} aria-label="Close payment details">
          Close
        </Button>
      </div>

      <Stack direction="row" gap="xs" wrap align="center">
        <Badge tone={OUTCOME_TONE[p.outcome]} dot>
          {OUTCOME_LABEL[p.outcome]} · {p.status}
        </Badge>
        {p.approval ? (
          <Badge tone={APPROVAL_TONE[p.approval]} dot>
            {APPROVAL_LABEL[p.approval]}
          </Badge>
        ) : null}
        {p.simulated ? <Tag>Simulated</Tag> : null}
      </Stack>

      <Section title="Buyer">
        {p.buyer?.name || p.buyer?.email ? (
          <>
            <Rows>
              {p.buyer.name ? <Row label="Name">{p.buyer.name}</Row> : null}
              {p.buyer.email ? (
                <Row label="Email">
                  <a href={`mailto:${p.buyer.email}`} {...stylex.props(styles.link)}>
                    {p.buyer.email}
                  </a>
                </Row>
              ) : null}
            </Rows>
            <Text size="xs" tone="tertiary">
              As sent with the order. What an agent sends is not verified.
            </Text>
          </>
        ) : (
          <Text size="sm" tone="secondary">
            The agent didn&apos;t say who it was buying for.
          </Text>
        )}
      </Section>

      <Section title="Agent">
        <Rows>
          <Row label="Agent">{p.agent}</Row>
          <Row label="Identity">
            {p.verified ? `Verified${p.protocol ? ` · ${p.protocol}` : ''}` : 'Unsigned: unknown agent'}
          </Row>
          {p.agentOrigin ? (
            <Row label="Signed by">
              <Code>{p.agentOrigin}</Code>
            </Row>
          ) : null}
        </Rows>
      </Section>

      <Section title="Decision">
        <Rows>
          <Row label="Why">{p.reason}</Row>
          {p.code ? (
            <Row label="Code">
              <Code>{p.code}</Code>
            </Row>
          ) : null}
          {p.policyVersion ? <Row label="Guardrails">Version {p.policyVersion}</Row> : null}
          {p.stage && p.stage !== 'checkout' ? <Row label="Stage">{p.stage}</Row> : null}
        </Rows>
        {p.checks?.length ? (
          <ol aria-label="Checks" {...stylex.props(styles.checks)}>
            {p.checks.map((check, i) => (
              <li key={`${check.check}-${i}`} {...stylex.props(styles.check)}>
                <span aria-hidden {...stylex.props(styles.mark, check.passed ? styles.markPass : styles.markFail)}>
                  {check.passed ? '✓' : '✕'}
                </span>
                <span {...stylex.props(styles.checkText)}>
                  <Text as="span" size="sm" weight="medium" tone="strong">
                    {CHECK_LABEL[check.check] ?? check.check}
                    <span {...stylex.props(styles.srOnly)}>{check.passed ? ': passed' : ': failed'}</span>
                  </Text>
                  <Text as="span" size="xs" tone="secondary">
                    {check.detail}
                  </Text>
                </span>
              </li>
            ))}
          </ol>
        ) : null}
      </Section>

      <Section title="Request">
        <Rows>
          <Row label="Time">{dateTime.format(p.at)}</Row>
          {p.from ? (
            <Row label="From">
              {p.from.city === p.from.country ? countryName(p.from.country) : `${p.from.city}, ${countryName(p.from.country)}`}
            </Row>
          ) : null}
          {p.attemptId ? (
            <Row label="Attempt">
              <Code>{p.attemptId}</Code>
            </Row>
          ) : null}
        </Rows>
      </Section>

      {p.receiptUrl && isPaid(p) ? (
        <a href={p.receiptUrl} target="_blank" rel="noreferrer" {...stylex.props(styles.receipt)}>
          Open the signed receipt (JSON) ↗
        </a>
      ) : null}

      {/* Keyed by state: a new answer or receipt means a fresh log. */}
      <TransactionLog key={`${p.attemptId ?? p.at}-${p.approval ?? ''}-${p.outcome}`} payment={p} />
    </div>
  );
}

type LogState = { status: 'idle' | 'loading' | 'error' } | { status: 'ready'; json: string };

/** View or download everything logged for this transaction, as JSON. */
function TransactionLog({ payment }: { payment: PaymentDetail }) {
  const [log, setLog] = useState<LogState>({ status: 'idle' });
  const [open, setOpen] = useState(false);

  async function load(): Promise<string | null> {
    if (log.status === 'ready') return log.json;
    setLog({ status: 'loading' });
    try {
      // The summary shown in this panel, plus the SDK's own log when there is one.
      const transaction: Partial<PaymentDetail> = { ...payment };
      delete transaction.logUrl; // internal link, not part of the log
      let body: object = { simulated: true, note: 'Generated demo traffic: there is no SDK log for it.', transaction };
      if (payment.logUrl) {
        const response = await fetch(payment.logUrl, { cache: 'no-store' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        body = { transaction, ...((await response.json()) as object) };
      }
      const json = JSON.stringify(body, null, 2);
      setLog({ status: 'ready', json });
      return json;
    } catch {
      setLog({ status: 'error' });
      return null;
    }
  }

  async function download() {
    const json = await load();
    if (!json) return;
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `openbuy-transaction-${payment.attemptId ?? `simulated-${payment.at}`}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Section title="Logs">
      <Text size="xs" tone="tertiary">
        Everything logged for this transaction: the SDK&apos;s decision and checks, what it reported, the
        person&apos;s answer and the signed receipt. Payment tokens are never included.
      </Text>
      <Stack direction="row" gap="xs" wrap>
        <Button
          variant="secondary"
          size="sm"
          aria-expanded={open}
          onClick={() => {
            setOpen((value) => !value);
            if (!open) void load();
          }}
        >
          {open ? 'Hide JSON' : 'View JSON'}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => void download()} disabled={log.status === 'loading'}>
          Download JSON
        </Button>
      </Stack>
      {open ? (
        log.status === 'ready' ? (
          <pre tabIndex={0} aria-label="Transaction log (JSON)" {...stylex.props(styles.json)}>
            {log.json}
          </pre>
        ) : (
          <Text size="xs" tone={log.status === 'error' ? 'danger' : 'tertiary'}>
            {log.status === 'error' ? 'Could not load the log.' : 'Loading…'}
          </Text>
        )
      ) : null}
    </Section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section {...stylex.props(styles.section)}>
      <Text as="div" size="xs" weight="medium" tone="secondary" xstyle={styles.sectionTitle}>
        {title}
      </Text>
      {children}
    </section>
  );
}

const Rows = ({ children }: { children: ReactNode }) => <dl {...stylex.props(styles.rows)}>{children}</dl>;

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div {...stylex.props(styles.row)}>
      <dt {...stylex.props(styles.dt)}>{label}</dt>
      <dd {...stylex.props(styles.dd)}>{children}</dd>
    </div>
  );
}

const styles = stylex.create({
  dialog: {
    // The page reset zeroes margins; auto margins re-center the modal.
    margin: 'auto',
    padding: 0,
    width: 'min(560px, calc(100vw - 32px))',
    maxHeight: 'min(86dvh, 880px)',
    overflowY: 'auto',
    color: colors.text,
    backgroundColor: colors.surfaceRaised,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.xxxl,
    boxShadow: shadows.menu,
    '::backdrop': {
      backgroundColor: colors.overlay,
    },
  },
  body: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.lg,
    padding: { default: space.lg, [media.sm]: '28px' },
  },
  header: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space.md,
  },
  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xs,
    paddingTop: space.md,
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: colors.border,
  },
  sectionTitle: {
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
  },
  rows: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xs,
  },
  row: {
    display: 'grid',
    gridTemplateColumns: { default: '1fr', [media.sm]: '120px 1fr' },
    gap: { default: '2px', [media.sm]: space.md },
    alignItems: 'baseline',
  },
  dt: {
    fontSize: fontSizes.label,
    color: colors.textSecondary,
  },
  dd: {
    minWidth: 0,
    fontSize: fontSizes.sm,
    color: colors.textStrong,
    overflowWrap: 'anywhere',
  },
  link: {
    color: colors.textStrong,
    textDecorationLine: 'underline',
    textDecorationColor: colors.borderStrong,
    textUnderlineOffset: '3px',
  },
  checks: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xs,
    marginTop: space.xs,
    listStyle: 'none',
  },
  check: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: space.sm,
  },
  mark: {
    flexShrink: 0,
    display: 'grid',
    placeItems: 'center',
    width: '20px',
    height: '20px',
    marginTop: '1px',
    fontSize: fontSizes.xs,
    borderRadius: radii.full,
  },
  markPass: {
    color: colors.success,
    backgroundColor: colors.successSubtle,
  },
  markFail: {
    color: colors.danger,
    backgroundColor: colors.dangerSubtle,
  },
  checkText: {
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
  },
  srOnly: {
    position: 'absolute',
    width: '1px',
    height: '1px',
    overflow: 'hidden',
    clipPath: 'inset(50%)',
    whiteSpace: 'nowrap',
  },
  json: {
    maxHeight: '320px',
    overflow: 'auto',
    margin: 0,
    padding: space.sm,
    fontFamily: fonts.mono,
    fontSize: fontSizes.xs,
    lineHeight: 1.55,
    color: colors.text,
    whiteSpace: 'pre',
    backgroundColor: colors.fill,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.lg,
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineColor: colors.focusRing,
  },
  receipt: {
    alignSelf: 'flex-start',
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.control,
    color: colors.textStrong,
    textDecorationLine: 'underline',
    textDecorationColor: colors.borderStrong,
    textUnderlineOffset: '3px',
  },
});
