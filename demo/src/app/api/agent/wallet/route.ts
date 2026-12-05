import { connection } from 'next/server';
import { errorResponse, unauthorized } from '@/lib/platform';
import { resetWallet, walletFor, walletSummary } from '@/lib/wallet';
import { agentSession } from '../session';

function sessionFor(request: Request) {
  const session = agentSession(request, new URL(request.url).searchParams.get('session'));
  if (session === 'no_account') return unauthorized();
  if (session === 'bad_session') return errorResponse(400, 'bad_session', 'Send ?session=');
  return session;
}

// The agent's wallet for a chat session of the signed-in account: GET to show it, DELETE to start
// over (€1,000, no purchases). Needs the account's API key.
export async function GET(request: Request) {
  await connection();
  const session = sessionFor(request);
  return session instanceof Response ? session : Response.json(walletSummary(walletFor(session.key)));
}

export async function DELETE(request: Request) {
  const session = sessionFor(request);
  return session instanceof Response ? session : Response.json(walletSummary(resetWallet(session.key)));
}
