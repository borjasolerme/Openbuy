import * as stylex from '@stylexjs/stylex';
import { Badge, Text } from '@/components/ui';
import { colors, fonts, fontSizes, fontWeights, radii, shadows, space } from '@/styles/tokens.stylex';

/*
 * Small static pictures of the product for the homepage. The values are the
 * demo store's defaults (README): €300 at once, €300–500 with the person's
 * OK, blocked above €500, €1,000 a month.
 */

const RULES = [
  { range: 'Up to €300', result: 'Pays at once', tone: 'success' },
  { range: '€300 to €500', result: 'Asks the person', tone: 'warning', match: true },
  { range: 'Above €500', result: 'Blocked', tone: 'danger' },
] as const;

/** One checkout request, and the rule that decides it. */
export function DecisionPreview() {
  return (
    <figure {...stylex.props(styles.frame, styles.decision)}>
      <figcaption {...stylex.props(styles.request)}>
        <span {...stylex.props(styles.mono)}>POST /checkout</span>
        <span {...stylex.props(styles.mono, styles.strong)}>€340</span>
        <span {...stylex.props(styles.agent)}>Signed by chatgpt.com</span>
      </figcaption>
      <ul {...stylex.props(styles.rules)}>
        {RULES.map((rule) => (
          <li
            key={rule.range}
            aria-current={'match' in rule ? 'true' : undefined}
            {...stylex.props(styles.rule, 'match' in rule && styles.matched)}
          >
            <Text as="span" size="sm" tone={'match' in rule ? 'strong' : 'secondary'}>
              {rule.range}
            </Text>
            {'match' in rule ? (
              <Badge tone={rule.tone}>{rule.result}</Badge>
            ) : (
              <Text as="span" size="sm" tone="tertiary">
                {rule.result}
              </Text>
            )}
          </li>
        ))}
      </ul>
    </figure>
  );
}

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

/** The bank's question on the person's phone. */
export function ApprovalPreview() {
  return (
    <div {...stylex.props(styles.frame, styles.approval)}>
      <Text size="xs" tone="tertiary">
        Your bank
      </Text>
      <Text size="lg" weight="medium" tone="strong">
        Pay €340 to Demo store?
      </Text>
      <div aria-hidden {...stylex.props(styles.answers)}>
        <span {...stylex.props(styles.answer)}>No</span>
        <span {...stylex.props(styles.answer, styles.yes)}>Yes</span>
      </div>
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
  decision: {
    maxWidth: '520px',
    textAlign: 'start',
  },
  request: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: space.sm,
    rowGap: space.xxs,
    paddingBlock: space.sm,
    paddingInline: space.md,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: colors.border,
  },
  agent: {
    marginInlineStart: 'auto',
    fontSize: fontSizes.xs,
    color: colors.textTertiary,
  },
  rules: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xxs,
    padding: space.xs,
    listStyle: 'none',
  },
  rule: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    minHeight: '40px',
    paddingInline: space.sm,
    borderRadius: radii.lg,
  },
  matched: {
    backgroundColor: colors.fill,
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
  listLabel: {
    fontSize: fontSizes.sm,
    color: colors.text,
  },
  approval: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xs,
    maxWidth: '360px',
    padding: space.lg,
  },
  answers: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: space.xs,
    marginTop: space.sm,
  },
  answer: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '40px',
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.control,
    color: colors.textStrong,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.borderControl,
    borderRadius: radii.full,
  },
  yes: {
    color: colors.textInverse,
    backgroundColor: colors.emphasis,
    borderColor: colors.emphasis,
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
