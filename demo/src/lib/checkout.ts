import {
  type AgentGuidance,
  type Approval,
  approvalResponse,
  confirmationFor,
  type Decision,
  guidanceFor,
  rejectResponse,
  type SignedReceipt,
} from '@openbuy/merchant';
import { locationFromHeaders } from './geo';
import type { DemoStore } from './openbuy';
import type { Payment } from './payments/types';
import { errorResponse } from './platform';

/** The demo bank's challenge code (the diagram's "sandbox: 123"). */
const SANDBOX_CODE = '123';

export const clientIp = (request: Request) =>
  request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

/**
 * What a paid answer tells the agent: the confirmation for the person (order
 * reference, amount, receipt), and the payment's provider and status. The
 * provider's dashboard link stays with the store: a shopper cannot open it.
 */
function paidJson(store: DemoStore, attemptId: string) {
  const payment = store.payments.get(attemptId);
  const confirmation = store.confirmations.get(attemptId);
  return {
    ...(confirmation ? { confirmation } : {}),
    ...(payment ? { payment: { provider: payment.provider, status: payment.status } } : {}),
  };
}

/** A card hold, for the agent: that the money is reserved, not the store's dashboard link. */
const holdJson = (held: Payment | undefined) => (held ? { hold: { provider: held.provider, status: held.status } } : {});

/**
 * A payment problem, in the same shape the SDK uses for its own refusals
 * (`guidance`), so the agent can tell the person what happened and what to do.
 */
const paymentProblem = (status: 502 | 503, code: string, message: string, guidance: AgentGuidance) =>
  Response.json({ error: { code, message }, guidance }, { status });

const paymentFailed = (error: unknown) =>
  paymentProblem(502, 'payment_failed', error instanceof Error ? error.message : 'The payment provider refused the payment', {
    message: 'The store accepted the purchase, but the payment did not go through. Nothing was charged.',
    action: 'retry_later',
    next: 'Try once more in a few minutes. If it fails again, tell the person the store’s payment provider refused it.',
    can_retry: true,
  });

/**
 * Take the money through the store's rail (simulated, OBP or Stripe), then
 * count it against the guardrails and write the signed receipt.
 */
export async function settle(store: DemoStore, decision: Decision, origin: string, approval?: Approval): Promise<SignedReceipt> {
  const held = approval ? store.holds.get(approval.id) : undefined;
  const payment = await store.rail.pay(decision, held);
  if (approval) store.holds.delete(approval.id);
  store.payments.set(decision.attemptId, payment);
  await store.openbuy.recordSpend(decision);
  const receipt = await store.openbuy.issueReceipt(decision, {
    priceCharged: decision.intent.amount ?? 0,
    paymentRef: payment.ref,
    paymentProvider: payment.provider,
    ...(approval ? { approval, scaProof: `demo-bank-code:${approval.id}` } : {}),
  });
  store.receipts.set(decision.attemptId, receipt);
  // What the shopper is told: an order reference they can use, and where their receipt is.
  store.confirmations.set(
    decision.attemptId,
    confirmationFor(receipt, {
      paidWith: store.rail.paidWith,
      ...(store.receiptPath ? { receiptUrl: new URL(store.receiptPath(decision.attemptId), origin).href } : {}),
      ...(payment.receiptUrl ? { providerReceiptUrl: payment.receiptUrl } : {}),
    }),
  );
  return receipt;
}

/** Give back money held for an approval that ended without a Yes. */
async function releaseHold(store: DemoStore, approvalId: string): Promise<void> {
  const held = store.holds.get(approvalId);
  if (!held || !store.rail.release) return;
  store.holds.delete(approvalId);
  await store.rail.release(held);
}

/** The store's checkout: run the SDK's checks, then pay, ask the person, or refuse. */
export async function handleCheckout(store: DemoStore, request: Request, basePath: string): Promise<Response> {
  const body: unknown = await request.json().catch(() => null);
  const { productId, quantity = 1 } = (typeof body === 'object' && body !== null ? body : {}) as {
    productId?: unknown;
    quantity?: unknown;
  };
  const product = store.products.find((p) => p.id === productId);
  if (!product) return errorResponse(400, 'unknown_product', 'Unknown productId');
  if (!Number.isInteger(quantity) || (quantity as number) < 1 || (quantity as number) > 20) {
    return errorResponse(400, 'bad_quantity', 'quantity must be a whole number from 1 to 20');
  }
  const count = quantity as number;
  const what = count === 1 ? product.name : `${count} × ${product.name}`;

  const decision = await store.openbuy.evaluate(request, {
    stage: 'checkout',
    amount: product.price * count, // always the store's price, never one sent by the agent
    body,
    ip: clientIp(request),
    description: what,
    location: locationFromHeaders(request.headers),
  });

  if (decision.outcome === 'reject') return rejectResponse(decision);

  // Refusals need no payment provider; anything that would take money does.
  const notReady = store.rail.missingSetup();
  if (notReady) {
    return paymentProblem(503, 'payments_not_configured', notReady, {
      message: `${store.merchant} cannot take payments right now because its payment provider is not set up. Nothing was charged.`,
      action: 'ask_person',
      next: 'Tell the person this store cannot be paid at the moment. Retrying will not help until the store fixes it.',
      can_retry: false,
    });
  }

  if (decision.outcome === 'needs_approval') {
    const approval = await store.openbuy.requestApproval(decision);
    let held: Payment | undefined;
    if (store.rail.hold) {
      try {
        held = await store.rail.hold(decision);
        store.holds.set(approval.id, held);
      } catch (error) {
        await store.openbuy.resolveApproval(approval.id, 'declined', { method: 'payment-hold-failed' });
        return paymentFailed(error);
      }
    }
    // 202: the agent polls the `poll` URL until the person answers.
    return Response.json(
      {
        status: 'needs_approval',
        reason: decision.reason,
        approval_id: approval.id,
        expires_at: approval.expiresAt,
        poll: `${basePath}/checkout/${approval.id}`,
        ...holdJson(held),
        guidance: guidanceFor(decision),
      },
      { status: 202 },
    );
  }

  try {
    const receipt = await settle(store, decision, new URL(request.url).origin);
    return Response.json({
      status: 'approved',
      receipt_id: receipt.receipt.id,
      attempt_id: decision.attemptId,
      ...paidJson(store, decision.attemptId),
    });
  } catch (error) {
    return paymentFailed(error);
  }
}

/** What the agent gets when it polls an approval: 202 pending, 200 with the receipt, or 402. */
export async function approvalStatusResponse(store: DemoStore, approvalId: string): Promise<Response> {
  const approval = await store.openbuy.getApproval(approvalId);
  if (!approval) return errorResponse(404, 'unknown_approval', 'Unknown approval');
  if (approval.status === 'expired' || approval.status === 'declined') await releaseHold(store, approval.id);
  const receipt = store.receipts.get(approval.attemptId);
  return approval.status === 'approved' && receipt
    ? Response.json({
        status: 'approved',
        receipt_id: receipt.receipt.id,
        attempt_id: approval.attemptId,
        ...paidJson(store, approval.attemptId),
      })
    : approvalResponse(approval);
}

/** The payments waiting for the person (their bank app, in the demo). */
export async function listApprovals(store: DemoStore) {
  const approvals = await store.openbuy.listApprovals(20);
  return approvals.map((a) => ({
    id: a.id,
    status: a.status,
    merchant: store.merchant,
    amount: a.decision.intent.amount ?? 0,
    agent: a.decision.agent.status === 'verified' ? a.decision.agent.name : 'Unknown agent',
    expiresAt: a.expiresAt,
  }));
}

/**
 * The person's answer, from their bank app: POST { id, answer: "yes" | "no", code }.
 * DEMO ONLY: no authentication; anyone who knows the store can answer.
 */
export async function answerApproval(store: DemoStore, request: Request): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as { id?: string; answer?: string; code?: string };
  if (typeof body.id !== 'string' || (body.answer !== 'yes' && body.answer !== 'no')) {
    return errorResponse(400, 'bad_request', 'Send { id, answer: "yes" | "no", code }');
  }
  if (body.answer === 'yes' && body.code !== SANDBOX_CODE) {
    return errorResponse(400, 'wrong_code', 'Wrong code. In the sandbox it is 123.');
  }
  if (!(await store.openbuy.getApproval(body.id))) return errorResponse(404, 'unknown_approval', 'Unknown approval');
  const approval = await store.openbuy.resolveApproval(body.id, body.answer === 'yes' ? 'approved' : 'declined', {
    method: 'demo-bank-code',
  });
  if (approval.status !== 'approved') {
    await releaseHold(store, approval.id);
    return Response.json({ id: approval.id, status: approval.status });
  }
  // Pay only on a fresh Yes: an approval answered earlier, or expired, is returned unchanged.
  if (!store.receipts.has(approval.attemptId)) {
    try {
      await settle(store, approval.decision, new URL(request.url).origin, approval);
    } catch (error) {
      return paymentFailed(error);
    }
  }
  return Response.json({ id: approval.id, status: approval.status, ...paidJson(store, approval.attemptId) });
}
