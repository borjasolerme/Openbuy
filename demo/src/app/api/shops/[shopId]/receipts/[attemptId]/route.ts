import { verifyReceipt } from '@openbuy/merchant';
import { connection } from 'next/server';
import { shopFor } from '@/lib/demo-route';
import { errorResponse } from '@/lib/platform';

// The shopper's receipt for one purchase: what they were told (order reference, amount, how it
// was paid), the receipt the store signed, and whether that signature checks out. Anyone with the
// link can read it, like a receipt link in an email: the attempt id in it is not guessable.
export async function GET(request: Request, context: RouteContext<'/api/shops/[shopId]/receipts/[attemptId]'>) {
  await connection();
  const { shopId, attemptId } = await context.params;
  const found = await shopFor(request, shopId);
  if (found instanceof Response) return found;
  const { store } = found;
  const receipt = store.receipts.get(attemptId);
  const confirmation = store.confirmations.get(attemptId);
  if (!receipt || !confirmation) return errorResponse(404, 'no_receipt', 'No receipt for this purchase');
  return Response.json(
    {
      confirmation,
      /** The signed receipt with the store's public key: the proof of purchase, to keep or use in a dispute. */
      evidence: store.openbuy.disputeEvidence(receipt),
      signature_valid: await verifyReceipt(receipt, store.openbuy.receiptPublicKey()),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
