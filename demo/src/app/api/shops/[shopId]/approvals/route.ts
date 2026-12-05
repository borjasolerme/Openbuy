import { connection } from 'next/server';
import { answerApproval, listApprovals } from '@/lib/checkout';
import { shopFor } from '@/lib/demo-route';

// Stands in for the shopper's bank app: payments waiting for their answer (GET), and the answer (POST).
export async function GET(request: Request, context: RouteContext<'/api/shops/[shopId]/approvals'>) {
  await connection();
  const found = await shopFor(request, (await context.params).shopId);
  return found instanceof Response ? found : Response.json({ approvals: await listApprovals(found.store) });
}

export async function POST(request: Request, context: RouteContext<'/api/shops/[shopId]/approvals'>) {
  const found = await shopFor(request, (await context.params).shopId);
  return found instanceof Response ? found : answerApproval(found.store, request);
}
