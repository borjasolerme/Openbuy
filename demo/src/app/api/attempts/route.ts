import { connection } from 'next/server';
import { getDemo } from '@/lib/openbuy';

// The log of every attempt, for the dashboard. Payment credentials are left out.
export async function GET() {
  await connection(); // live data: never prerender or cache this route
  const { openbuy, receipts } = await getDemo();
  const decisions = await openbuy.listDecisions(50);
  // How each request for the person's OK ended, by attempt.
  const approvals = new Map((await openbuy.listApprovals(200)).map((a) => [a.attemptId, a.status]));
  return Response.json({
    attempts: decisions.map((d) => ({
      id: d.attemptId,
      at: d.at,
      agent: d.agent.status === 'verified' ? d.agent.name : d.agent.status === 'unknown' ? 'Unknown agent' : 'Invalid signature',
      stage: d.intent.stage,
      amount: d.intent.amount ?? null,
      currency: d.intent.currency,
      outcome: d.outcome,
      status: d.outcome === 'reject' ? d.status : null,
      reason: d.outcome === 'allow' ? null : d.reason,
      approval: approvals.get(d.attemptId) ?? null,
      hasReceipt: receipts.has(d.attemptId),
    })),
  });
}
