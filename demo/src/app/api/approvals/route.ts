import { connection } from 'next/server';
import { settle } from '@/lib/checkout';
import { getDemo } from '@/lib/openbuy';
import { MERCHANT } from '@/lib/products';

/** The demo bank's challenge code (the diagram's "sandbox: 123"). */
const SANDBOX_CODE = '123';

// The demo bank: what the person sees on their phone, and their answer.
export async function GET() {
  await connection(); // live data: never prerender or cache
  const { openbuy } = await getDemo();
  const approvals = await openbuy.listApprovals(20);
  return Response.json({
    approvals: approvals.map((a) => ({
      id: a.id,
      status: a.status,
      merchant: MERCHANT,
      amount: a.decision.intent.amount ?? 0,
      agent: a.decision.agent.status === 'verified' ? a.decision.agent.name : 'Unknown agent',
      expiresAt: a.expiresAt,
    })),
  });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { id?: string; answer?: string; code?: string };
  if (typeof body.id !== 'string' || (body.answer !== 'yes' && body.answer !== 'no')) {
    return Response.json({ error: { code: 'bad_request', message: 'Send { id, answer: "yes" | "no", code }' } }, { status: 400 });
  }
  if (body.answer === 'yes' && body.code !== SANDBOX_CODE) {
    return Response.json({ error: { code: 'wrong_code', message: 'Wrong code. In the sandbox it is 123.' } }, { status: 400 });
  }

  const { openbuy } = await getDemo();
  if (!(await openbuy.getApproval(body.id))) {
    return Response.json({ error: { code: 'unknown_approval', message: 'Unknown approval' } }, { status: 404 });
  }
  const approval = await openbuy.resolveApproval(body.id, body.answer === 'yes' ? 'approved' : 'declined', {
    method: 'demo-bank-code',
  });
  // Pay only on a fresh Yes: an approval answered earlier, or expired, is returned unchanged.
  const { receipts } = await getDemo();
  if (approval.status === 'approved' && !receipts.has(approval.attemptId)) await settle(approval.decision, approval);
  return Response.json({ id: approval.id, status: approval.status });
}
