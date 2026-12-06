import { connection, type NextRequest } from 'next/server';
import { attemptsFromEvents } from '@/lib/activity';
import { accountFromSession, listEvents, signedOut } from '@/lib/platform';

// The signed-in user's latest attempts, newest first: GET ?limit=100 (max 500).
// `lastEventId` is where the live stream should start.
export async function GET(request: NextRequest) {
  await connection(); // the log changes on every request: never prerender
  const account = await accountFromSession(request);
  if (!account) return signedOut();
  const limit = Math.min(500, Math.max(1, Number(request.nextUrl.searchParams.get('limit')) || 100));
  const events = await listEvents(account.id, limit);
  return Response.json(
    { attempts: attemptsFromEvents(account, events.toReversed()), lastEventId: events[0]?.id ?? 0 },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
