import type { AccountEvent } from '@openbuy/merchant';
import { connection } from 'next/server';
import { loadAttemptsOf, recordApprovalOnGlobe, recordOnGlobe } from '@/lib/globe-events';
import { accountFromRequest, addEvent, errorResponse, listEvents, unauthorized } from '@/lib/platform';

// Decisions and approvals reported by the account's stores (POST, from the SDK),
// read by the Activity tab (GET). Checkout decisions also go on the account's globe.
export async function POST(request: Request) {
  const account = accountFromRequest(request);
  if (!account) return unauthorized();
  const event = (await request.json().catch(() => null)) as AccountEvent | null;
  if (!event || (event.type !== 'decision' && event.type !== 'approval') || typeof event.attemptId !== 'string') {
    return errorResponse(400, 'bad_event', 'Not a decision or approval event');
  }
  loadAttemptsOf(account); // refill the history first, so this event is not counted twice
  addEvent(account.id, event);
  if (event.type === 'decision') recordOnGlobe(account, event);
  else recordApprovalOnGlobe(account, event);
  return new Response(null, { status: 204 });
}

export async function GET(request: Request) {
  await connection();
  const account = accountFromRequest(request);
  if (!account) return unauthorized();
  return Response.json({ events: listEvents(account.id) });
}
