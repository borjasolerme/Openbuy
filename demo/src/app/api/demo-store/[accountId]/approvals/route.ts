import { connection } from 'next/server';
import { settle } from '@/lib/checkout';
import { storeFor } from '@/lib/demo-route';
import { errorResponse } from '@/lib/platform';

/** The demo bank's challenge code (the diagram's "sandbox: 123"). */
const SANDBOX_CODE = '123';

// Stands in for the person's bank: payments waiting for their answer (GET), and the answer (POST).
// DEMO ONLY: no authentication; anyone who knows the account id can answer.
export async function GET(request: Request, context: RouteContext<'/api/demo-store/[accountId]/approvals'>) {
  await connection();
  const found = await storeFor(request, (await context.params).accountId);
  if (found instanceof Response) return found;
  const approvals = await found.store.openbuy.listApprovals(20);
  return Response.json({
    approvals: approvals.map((a) => ({
      id: a.id,
      status: a.status,
      merchant: found.store.openbuy.merchantName(), // from Settings, else the code's name
      amount: a.decision.intent.amount ?? 0,
      agent: a.decision.agent.status === 'verified' ? a.decision.agent.name : 'Unknown agent',
      expiresAt: a.expiresAt,
    })),
  });
}

export async function POST(request: Request, context: RouteContext<'/api/demo-store/[accountId]/approvals'>) {
  const found = await storeFor(request, (await context.params).accountId);
  if (found instanceof Response) return found;
  const body = (await request.json().catch(() => ({}))) as { id?: string; answer?: string; code?: string };
  if (typeof body.id !== 'string' || (body.answer !== 'yes' && body.answer !== 'no')) {
    return errorResponse(400, 'bad_request', 'Send { id, answer: "yes" | "no", code }');
  }
  if (body.answer === 'yes' && body.code !== SANDBOX_CODE) {
    return errorResponse(400, 'wrong_code', 'Wrong code. In the sandbox it is 123.');
  }
  const { store } = found;
  if (!(await store.openbuy.getApproval(body.id))) return errorResponse(404, 'unknown_approval', 'Unknown approval');
  const approval = await store.openbuy.resolveApproval(body.id, body.answer === 'yes' ? 'approved' : 'declined', {
    method: 'demo-bank-code',
  });
  // Pay only on a fresh Yes: an approval answered earlier, or expired, is returned unchanged.
  if (approval.status === 'approved' && !store.receipts.has(approval.attemptId)) await settle(store, approval.decision, approval);
  return Response.json({ id: approval.id, status: approval.status });
}
