import { type Approval, approvalResponse, type Decision, rejectResponse, type SignedReceipt } from '@openbuy/merchant';
import { getDemo } from './openbuy';
import { PRODUCTS } from './products';

export const clientIp = (request: Request) =>
  request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

/**
 * "Pay" and write the signed receipt. The payment is SIMULATED: no bank or
 * card is involved yet. A real store charges here (OBP, Stripe) first.
 */
export async function settle(decision: Decision, approval?: Approval): Promise<SignedReceipt> {
  const { openbuy, receipts } = await getDemo();
  await openbuy.recordSpend(decision);
  const receipt = await openbuy.issueReceipt(decision, {
    priceCharged: decision.intent.amount ?? 0,
    paymentRef: `simulated_${decision.attemptId.slice(0, 8)}`,
    paymentProvider: 'simulated',
    ...(approval ? { approval, scaProof: `demo-bank-code:${approval.id}` } : {}),
  });
  receipts.set(decision.attemptId, receipt);
  return receipt;
}

/** The store's checkout: run the SDK's 5 checks, then pay, ask the person, or refuse. */
export async function handleCheckout(request: Request): Promise<Response> {
  const body: unknown = await request.json().catch(() => null);
  const productId = typeof body === 'object' && body !== null ? (body as { productId?: unknown }).productId : undefined;
  const product = PRODUCTS.find((p) => p.id === productId);
  if (!product) {
    return Response.json({ error: { code: 'unknown_product', message: 'Unknown productId' } }, { status: 400 });
  }

  const { openbuy } = await getDemo();
  const decision = await openbuy.evaluate(request, {
    stage: 'checkout',
    amount: product.price, // always the store's price, never one sent by the agent
    body,
    ip: clientIp(request),
  });

  if (decision.outcome === 'reject') return rejectResponse(decision);

  if (decision.outcome === 'needs_approval') {
    const approval = await openbuy.requestApproval(decision);
    // 202: the agent polls GET /api/checkout/{approval_id} until the person answers.
    return Response.json(
      {
        status: 'needs_approval',
        reason: decision.reason,
        approval_id: approval.id,
        expires_at: approval.expiresAt,
        poll: `/api/checkout/${approval.id}`,
      },
      { status: 202 },
    );
  }

  const receipt = await settle(decision);
  return Response.json({ status: 'approved', receipt_id: receipt.receipt.id, attempt_id: decision.attemptId });
}

/** What the agent gets when it polls an approval: 202 pending, 200 with the receipt, or 402. */
export async function approvalStatusResponse(approvalId: string): Promise<Response> {
  const { openbuy, receipts } = await getDemo();
  const approval = await openbuy.getApproval(approvalId);
  if (!approval) return Response.json({ error: { code: 'unknown_approval', message: 'Unknown approval' } }, { status: 404 });
  const receipt = receipts.get(approval.attemptId);
  return approval.status === 'approved' && receipt
    ? Response.json({ status: 'approved', receipt_id: receipt.receipt.id, attempt_id: approval.attemptId })
    : approvalResponse(approval);
}
