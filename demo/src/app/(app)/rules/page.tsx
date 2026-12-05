import type { Metadata } from 'next';
import * as stylex from '@stylexjs/stylex';
import { type AgentLimits, decideCheckout, money } from '@openbuy/merchant';
import { Badge, Card, Code, Stack, Text } from '@/components/ui';
import type { BadgeTone } from '@/components/ui';
import { CodeBlock } from '@/components/demo/CodeBlock';
import { DemoPage } from '@/components/demo/DemoPage';
import { POLICY } from '@/lib/openbuy';
import { formatEur } from '@/lib/products';
import { POLICY_SNIPPET } from '@/lib/sdk-snippets';
import { colors, space } from '@/styles/tokens.stylex';

export const metadata: Metadata = { title: 'Rules' };

const AMOUNTS = [50, 120, 300, 340, 500, 650].map(money);

function outcome(agent: 'verified' | 'unknown', amount: number): { label: string; tone: BadgeTone } {
  const ruling = decideCheckout(POLICY, { agent, amount, currency: 'EUR' });
  if (ruling.outcome === 'allow') return { label: 'Pays at once', tone: 'success' };
  if (ruling.outcome === 'needs_approval') return { label: 'Asks the person', tone: 'warning' };
  return { label: `Blocked ${ruling.status}`, tone: 'danger' };
}

function Limits({ title, limits }: { title: string; limits: AgentLimits | 'block' }) {
  return (
    <Card variant="solid">
      <Stack gap="sm">
        <Text weight="medium">{title}</Text>
        {limits === 'block' ? (
          <Text size="sm" tone="secondary">
            Cannot check out.
          </Text>
        ) : (
          <Stack gap="xxs">
            <Text size="sm" tone="secondary">
              {limits.alwaysAsk || limits.autoApproveMax === 0
                ? 'Always asks the person'
                : `Pays at once up to ${formatEur(limits.autoApproveMax)}`}
            </Text>
            <Text size="sm" tone="secondary">
              Asks the person up to {formatEur(limits.blockAbove)}, blocked above
            </Text>
            <Text size="sm" tone="secondary">
              {formatEur(limits.monthlyLimit)} per month
              {limits.dailyLimit === undefined ? '' : `, ${formatEur(limits.dailyLimit)} per day`}
            </Text>
          </Stack>
        )}
      </Stack>
    </Card>
  );
}

// The store's rules, read from the policy the demo store sets in code.
export default function RulesPage() {
  return (
    <DemoPage eyebrow="Rules" title="What this store accepts">
      <Text tone="secondary">
        The store sets these in code, in one <Code>policy</Code>. A decision depends only on the policy, the request
        and what was already spent, so the same purchase always gets the same answer. Policy version{' '}
        <Code>{POLICY.version}</Code>.
      </Text>

      <div {...stylex.props(styles.grid)}>
        <Limits title="Verified agents" limits={POLICY.verified} />
        <Limits title="Unknown agents (no signature)" limits={POLICY.unknown} />
      </div>

      <Card variant="solid">
        <Stack gap="md">
          <Text weight="medium">What happens to a purchase</Text>
          <table {...stylex.props(styles.table)}>
            <thead>
              <tr>
                <th {...stylex.props(styles.cell, styles.head)}>Price</th>
                <th {...stylex.props(styles.cell, styles.head)}>Verified agent</th>
                <th {...stylex.props(styles.cell, styles.head)}>Unknown agent</th>
              </tr>
            </thead>
            <tbody>
              {AMOUNTS.map((amount) => {
                const verified = outcome('verified', amount);
                const unknown = outcome('unknown', amount);
                return (
                  <tr key={amount}>
                    <td {...stylex.props(styles.cell)}>{formatEur(amount)}</td>
                    <td {...stylex.props(styles.cell)}>
                      <Badge tone={verified.tone}>{verified.label}</Badge>
                    </td>
                    <td {...stylex.props(styles.cell)}>
                      <Badge tone={unknown.tone}>{unknown.label}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Stack>
      </Card>

      <Card variant="solid">
        <Stack gap="sm">
          <Text weight="medium">Also in the policy</Text>
          <Text size="sm" tone="secondary">
            More than {POLICY.rateLimit.max} checkout attempts in {POLICY.rateLimit.windowMs / 1000} s: blocked for{' '}
            {POLICY.rateLimit.blockMs / 1000} s (429).
          </Text>
          <Text size="sm" tone="secondary">
            The person has {POLICY.approvalTimeoutMs / 60_000} minutes to answer. No answer, or No: the agent gets 402.
          </Text>
          <Text size="sm" tone="secondary">
            Currencies: {POLICY.currencies === 'any' ? 'any' : POLICY.currencies.join(', ')}. A fake or expired
            signature gets 401 at checkout
            {POLICY.badSignatureWhileBrowsing === 'allow' ? '; the catalogue and cart stay open.' : ' and everywhere else.'}
          </Text>
        </Stack>
      </Card>

      <Card variant="solid">
        <Stack gap="md">
          <Text weight="medium">How a store sets it</Text>
          <CodeBlock label="Policy in code">{POLICY_SNIPPET}</CodeBlock>
        </Stack>
      </Card>
    </DemoPage>
  );
}

const styles = stylex.create({
  grid: {
    display: 'grid',
    gridTemplateColumns: { default: '1fr', '@media (min-width: 640px)': '1fr 1fr' },
    gap: space.sm,
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
  },
  cell: {
    paddingBlock: space.xs,
    paddingInlineEnd: space.md,
    textAlign: 'start',
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: colors.border,
    fontSize: '0.875rem',
  },
  head: {
    borderTopWidth: 0,
    fontWeight: 500,
    color: colors.textSecondary,
  },
});
