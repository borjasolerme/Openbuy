import type { Approval, Decision } from '@openbuy/merchant';
import { connection } from 'next/server';
import { storeForAttempt } from '@/lib/demo-route';
import { errorResponse, listEvents } from '@/lib/platform';

// Everything logged for one transaction, as JSON (the payment details panel's
// "View / Download JSON"): the SDK's full decision, what it reported to the
// dashboard, the person's answer, and the signed receipt with its public key.
//
// Payment credentials are never exported: a token in the decision is redacted.
// Demo caveat: like the other demo-store routes, this doesn't check who asks.

const MAX_LOOKUP = 1_000;

/** The decision with its payment token (e.g. a Stripe SPT) replaced. */
function redact(decision: Decision): Decision {
  if (!decision.payment?.token) return decision;
  return { ...decision, payment: { ...decision.payment, token: '[redacted]' } };
}

/** An approval without its copy of the decision (already exported above, and it may hold a token). */
function withoutDecision(approval: Approval): Omit<Approval, 'decision'> {
  const copy: Partial<Approval> = { ...approval };
  delete copy.decision;
  return copy as Omit<Approval, 'decision'>;
}

export async function GET(request: Request, context: RouteContext<'/api/demo-store/[accountId]/transactions/[attemptId]'>) {
  await connection(); // live data: never prerender
  const { accountId, attemptId } = await context.params;
  const found = await storeForAttempt(request, accountId, attemptId);
  if (found instanceof Response) return found;
  const { openbuy, receipts } = found.store;

  const decision = (await openbuy.listDecisions(MAX_LOOKUP)).find((d) => d.attemptId === attemptId);
  // Reported events are newest first; the log reads oldest first.
  const events = listEvents(accountId, MAX_LOOKUP)
    .filter((event) => event.attemptId === attemptId)
    .reverse();
  if (!decision && events.length === 0) return errorResponse(404, 'unknown_attempt', 'No transaction with this attempt id');

  const approvals = (await openbuy.listApprovals(MAX_LOOKUP)).filter((a) => a.attemptId === attemptId).map(withoutDecision);
  const receipt = receipts.get(attemptId);

  return Response.json(
    {
      attemptId,
      exportedAt: new Date().toISOString(),
      /** The SDK's decision: agent identity, intent, limits, mandates, checks, outcome. */
      decision: decision ? redact(decision) : null,
      /** What the SDK reported to the dashboard (decision, then the person's answer). */
      events,
      /** The approval request and how the person answered, if they were asked. */
      approvals,
      /** Signed receipt, public key and summary, once paid (the dispute evidence). */
      receipt: receipt ? openbuy.disputeEvidence(receipt) : null,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
