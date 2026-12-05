import { connection } from 'next/server';
import { answerApproval, listApprovals } from '@/lib/checkout';
import { storeFor } from '@/lib/demo-route';

// Stands in for the person's bank: payments waiting for their answer (GET), and the answer (POST).
export async function GET(request: Request, context: RouteContext<'/api/demo-store/[accountId]/approvals'>) {
  await connection();
  const found = await storeFor(request, (await context.params).accountId);
  return found instanceof Response ? found : Response.json({ approvals: await listApprovals(found.store) });
}

export async function POST(request: Request, context: RouteContext<'/api/demo-store/[accountId]/approvals'>) {
  const found = await storeFor(request, (await context.params).accountId);
  return found instanceof Response ? found : answerApproval(found.store, request);
}
