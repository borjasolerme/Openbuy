import type { AccountEvent } from '@openbuy/merchant';
import { connection } from 'next/server';
import { accountFromApiKey, addEvent, errorResponse, listEvents, overLimit, tooManyRequests, unauthorized } from '@/lib/platform';

const MAX_BYTES = 64_000;
const PER_MINUTE = 1_200; // per account: 20 checkouts a second

// Decisions and approvals reported by the account's stores (POST, from the
// SDK). GET returns the latest 100, newest first. Both take the API key.
export async function POST(request: Request) {
  const account = await accountFromApiKey(request);
  if (!account) return unauthorized();
  if (await overLimit(`events:${account.id}`, PER_MINUTE, 60)) return tooManyRequests(60);
  const text = await request.text();
  if (text.length > MAX_BYTES) return errorResponse(413, 'too_large', 'The event is too large');
  let event: AccountEvent | null = null;
  try {
    event = JSON.parse(text) as AccountEvent;
  } catch {
    // handled below
  }
  if (!event || (event.type !== 'decision' && event.type !== 'approval') || typeof event.attemptId !== 'string') {
    return errorResponse(400, 'bad_event', 'Not a decision or approval event');
  }
  await addEvent(account.id, event);
  return new Response(null, { status: 204 });
}

export async function GET(request: Request) {
  await connection();
  const account = await accountFromApiKey(request);
  if (!account) return unauthorized();
  return Response.json({ events: (await listEvents(account.id)).map(({ event }) => event) });
}
