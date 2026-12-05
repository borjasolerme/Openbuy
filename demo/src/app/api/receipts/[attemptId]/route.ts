import { getDemo } from '@/lib/openbuy';

// JSON export of the evidence for a dispute: the signed receipt, the public key and a summary.
export async function GET(_request: Request, context: RouteContext<'/api/receipts/[attemptId]'>) {
  const { attemptId } = await context.params;
  const { openbuy, receipts } = await getDemo();
  const receipt = receipts.get(attemptId);
  return receipt
    ? Response.json(openbuy.disputeEvidence(receipt))
    : Response.json({ error: { code: 'no_receipt', message: 'No receipt for this attempt' } }, { status: 404 });
}
