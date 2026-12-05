import { decideCheckout, money, type Policy, policyToCode, policyToInput, type PolicyInput } from '@openbuy/merchant';

export type PreviewCell = { label: string; tone: 'success' | 'warning' | 'danger' };
export type PreviewRow = { amount: number; verified: PreviewCell; unknown: PreviewCell };

/** What the dashboard needs to show a policy: its settings, the code for it, and what it does to sample prices. */
export type PolicyView = { policy: PolicyInput; code: string; preview: PreviewRow[] };

const SAMPLE_AMOUNTS = [50, 120, 300, 340, 500, 650].map(money);

function cell(policy: Policy, agent: 'verified' | 'unknown', amount: number): PreviewCell {
  const currency = policy.currencies === 'any' ? 'EUR' : (policy.currencies[0] ?? 'EUR');
  const ruling = decideCheckout(policy, { agent, amount, currency });
  if (ruling.outcome === 'allow') return { label: 'Pays at once', tone: 'success' };
  if (ruling.outcome === 'needs_approval') return { label: 'Asks the person', tone: 'warning' };
  return { label: `Blocked ${ruling.status}`, tone: 'danger' };
}

export function viewPolicy(policy: Policy): PolicyView {
  return {
    policy: policyToInput(policy),
    code: policyToCode(policy),
    preview: SAMPLE_AMOUNTS.map((amount) => ({
      amount,
      verified: cell(policy, 'verified', amount),
      unknown: cell(policy, 'unknown', amount),
    })),
  };
}
