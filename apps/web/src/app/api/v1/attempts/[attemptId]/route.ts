import { connection } from 'next/server';
import { accountFromSession, eventsOfAttempts, signedOut } from '@/lib/platform';

// Everything the store's SDK reported for one attempt, oldest first: the
// decision and the person's answers. For the dashboard's transaction log.
export async function GET(request: Request, { params }: { params: Promise<{ attemptId: string }> }) {
  await connection();
  const account = await accountFromSession(request);
  if (!account) return signedOut();
  const { attemptId } = await params;
  const events = await eventsOfAttempts(account.id, [attemptId]);
  return Response.json({ events: events.map(({ event }) => event) }, { headers: { 'Cache-Control': 'no-store' } });
}
