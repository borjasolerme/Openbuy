import { storeForAttempt } from '@/lib/demo-route';
import { errorResponse } from '@/lib/platform';

// JSON export of the evidence for a dispute: the signed receipt, the public key and a summary.
export async function GET(request: Request, context: RouteContext<'/api/demo-store/[accountId]/receipts/[attemptId]'>) {
  const { accountId, attemptId } = await context.params;
  const found = await storeForAttempt(request, accountId, attemptId);
  if (found instanceof Response) return found;
  const receipt = found.store.receipts.get(attemptId);
  return receipt
    ? Response.json(found.store.openbuy.disputeEvidence(receipt))
    : errorResponse(404, 'no_receipt', 'No receipt for this attempt');
}
