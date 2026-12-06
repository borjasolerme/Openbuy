import type { Decision } from './model.ts';

/**
 * A readable trace of a decision, for logs and debugging: the outcome, who the
 * agent is, and what each check found. Payment credentials are never printed.
 *
 * @example
 * createOpenbuy({ merchant: 'Your business', onDecision: (d) => console.log(explainDecision(d)) });
 */
export function explainDecision(decision: Decision): string {
  const { agent, intent } = decision;
  const who =
    agent.status === 'verified'
      ? `${agent.name} (${agent.protocol}, tag ${agent.tag}, key ${agent.keyId})`
      : agent.status === 'unknown'
        ? 'unknown agent (no signature)'
        : `invalid signature: ${agent.reason}`;
  const amount = intent.amount === undefined ? '' : ` ${(intent.amount / 100).toFixed(2)} ${intent.currency}`;
  const outcome =
    decision.outcome === 'allow'
      ? 'ALLOW'
      : decision.outcome === 'needs_approval'
        ? `NEEDS APPROVAL: ${decision.reason}`
        : `REJECT ${decision.status} ${decision.code}: ${decision.reason}`;

  return [
    `${outcome}${decision.replayed ? ' (replayed Idempotency-Key)' : ''}`,
    `  attempt  ${decision.attemptId} at ${decision.at}`,
    `  agent    ${who}`,
    `  intent   ${intent.stage}${amount} via ${intent.protocol}`,
    `  policy   ${decision.policyVersion}: auto ≤ ${decision.limits.autoApproveMax}, block > ${decision.limits.blockAbove ?? 'off'}, month ${decision.limits.monthlyLimit ?? 'off'}`,
    ...decision.mandates.map(
      (m) => `  mandate  ${m.source}${m.kind ? ` ${m.kind}` : ''}${m.verified ? '' : ' (unverified)'}`,
    ),
    ...(decision.payment ? [`  payment  ${decision.payment.type} (credential hidden)`] : []),
    ...decision.checks.map((c) => `  ${c.passed ? '✓' : '✗'} ${c.check.padEnd(10)} ${c.detail}`),
  ].join('\n');
}
