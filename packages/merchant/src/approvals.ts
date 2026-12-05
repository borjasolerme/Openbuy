import { approvalGuidance } from './guidance.ts';
import type { Decision } from './model.ts';

/**
 * Asking the person.
 *
 * When a decision is `needs_approval`, the store asks the person (a bank
 * challenge, 3-D Secure, its own page) and records the answer here. An
 * approval that is not answered in `policy.approvalTimeoutMs` (10 minutes by
 * default) is `expired`, with no timer running: the status is worked out from
 * the clock each time it is read.
 */
export type ApprovalStatus = 'pending' | 'approved' | 'declined' | 'expired';

export interface Approval {
  id: string;
  /** The attempt that needs the person's OK. */
  attemptId: string;
  status: ApprovalStatus;
  /** ISO times. */
  createdAt: string;
  expiresAt: string;
  resolvedAt?: string;
  /** How the person answered, e.g. "bank-challenge" or "3ds". */
  method?: string;
  /** The decision being approved. */
  decision: Extract<Decision, { outcome: 'needs_approval' }>;
}

/** The status of an approval at `nowMs`: a pending one past its deadline is expired. */
export function approvalStatusAt(approval: Approval, nowMs: number): ApprovalStatus {
  return approval.status === 'pending' && Date.parse(approval.expiresAt) <= nowMs ? 'expired' : approval.status;
}

/**
 * The response for the agent while it waits for the person:
 * - pending → 202
 * - declined or expired → 402 (`approval_declined`, `approval_expired`)
 * - approved → 200. Charge first, then answer with your own response instead.
 */
export function approvalResponse(approval: Approval): Response {
  const base = {
    approval_id: approval.id,
    attempt_id: approval.attemptId,
    expires_at: approval.expiresAt,
    guidance: approvalGuidance(approval),
  };
  switch (approval.status) {
    case 'pending':
      return Response.json({ status: 'needs_approval', ...base }, { status: 202 });
    case 'approved':
      return Response.json({ status: 'approved', ...base });
    case 'declined':
      return Response.json(
        { error: { code: 'approval_declined', message: 'The person declined the payment' }, ...base },
        { status: 402 },
      );
    case 'expired':
      return Response.json(
        { error: { code: 'approval_expired', message: 'The person did not answer in time' }, ...base },
        { status: 402 },
      );
  }
}
