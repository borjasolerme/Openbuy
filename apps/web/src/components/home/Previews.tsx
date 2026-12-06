import * as stylex from '@stylexjs/stylex';
import { Badge, Text } from '@/components/ui';
import { colors, fonts, fontSizes, radii, shadows, space } from '@/styles/tokens.stylex';

/*
 * Small static pictures of the product for the homepage, as a store sees it.
 * Limits are the SDK's defaults for verified agents: €300 at once, blocked
 * above €500, €1,000 a month.
 */

const LIMITS = [
  { label: 'Pay at once up to', value: '€300' },
  { label: 'Block purchases above', value: '€500' },
  { label: 'Monthly limit', value: '€1,000' },
  { label: 'Attempts in 10 seconds', value: '5' },
];

export function LimitsPreview() {
  return (
    <dl {...stylex.props(styles.frame, styles.list)}>
      {LIMITS.map((limit) => (
        <div key={limit.label} {...stylex.props(styles.listRow)}>
          <dt {...stylex.props(styles.listLabel)}>{limit.label}</dt>
          <dd {...stylex.props(styles.mono, styles.strong)}>{limit.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const VISITORS = [
  { header: 'Signature-Agent: chatgpt.com', label: 'Verified agent', tone: 'success' },
  { header: 'No signature', label: 'Unknown agent, the buyer is asked', tone: 'warning' },
  { header: 'Signature doesn’t verify', label: 'Rejected, 401', tone: 'danger' },
] as const;

/** How the SDK sorts the requests that reach a store's checkout. */
export function IdentityPreview({ protocols }: { protocols: string[] }) {
  return (
    <div {...stylex.props(styles.frame, styles.list)}>
      {VISITORS.map((visitor) => (
        <div key={visitor.header} {...stylex.props(styles.listRow, styles.visitor)}>
          <span {...stylex.props(styles.mono, styles.strong)}>{visitor.header}</span>
          <Badge tone={visitor.tone}>{visitor.label}</Badge>
        </div>
      ))}
      <Text size="xs" tone="tertiary" xstyle={styles.protocols}>
        Reads {protocols.join(', ')} and more.
      </Text>
    </div>
  );
}

const RECEIPT = `{
  "agent": "chatgpt.com",
  "policyVersion": "2026-12-01",
  "approval": { "by": "person" },
  "priceShown": 34000,
  "priceCharged": 34000,
  "scaProof": "3ds_…"
}
signature: Ed25519`;

export function ReceiptPreview() {
  return (
    <pre aria-label="A signed receipt" tabIndex={0} {...stylex.props(styles.frame, styles.receipt)}>
      <code>{RECEIPT}</code>
    </pre>
  );
}

const styles = stylex.create({
  frame: {
    margin: 0,
    width: '100%',
    backgroundColor: colors.surfaceRaised,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.xl,
    boxShadow: shadows.raised,
  },
  mono: {
    fontFamily: fonts.mono,
    fontSize: fontSizes.label,
    fontVariantNumeric: 'tabular-nums',
    color: colors.textSecondary,
  },
  strong: {
    color: colors.textStrong,
  },
  list: {
    display: 'flex',
    flexDirection: 'column',
    paddingBlock: space.xs,
    paddingInline: space.md,
  },
  listRow: {
    display: 'flex',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: space.md,
    paddingBlock: space.sm,
    borderTopWidth: { default: '1px', ':first-child': 0 },
    borderTopStyle: 'solid',
    borderTopColor: colors.border,
  },
  visitor: {
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  protocols: {
    paddingBlock: space.sm,
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: colors.border,
  },
  listLabel: {
    fontSize: fontSizes.sm,
    color: colors.text,
  },
  receipt: {
    overflowX: 'auto',
    paddingBlock: space.md,
    paddingInline: space.lg,
    fontFamily: fonts.mono,
    fontSize: fontSizes.label,
    lineHeight: 1.7,
    color: colors.text,
  },
});
