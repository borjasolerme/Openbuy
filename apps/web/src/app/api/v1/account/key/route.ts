import { accountForUser, createApiKey, errorResponse, overLimit, sessionOf, signedOut, tooManyRequests } from '@/lib/platform';

/** A key can only be made from a login this recent, so a forgotten open session is not enough. */
const FRESH_LOGIN_MS = 12 * 60 * 60 * 1000;

// POST: create the account's API key, replacing the old one, which stops
// working at once. The key is in this response only: Openbuy keeps its hash.
export async function POST(request: Request) {
  const session = await sessionOf(request);
  if (!session) return signedOut();
  if (Date.now() - new Date(session.session.createdAt).getTime() > FRESH_LOGIN_MS) {
    return errorResponse(403, 'login_again', 'For your security, log in again to create a key.');
  }
  const account = await accountForUser(session.user.id);
  if (await overLimit(`key:${account.id}`, 10, 60 * 60)) return tooManyRequests(60 * 60);
  const apiKey = await createApiKey(account.id);
  return Response.json({ apiKey, keyHint: apiKey.slice(-4) }, { headers: { 'Cache-Control': 'no-store' } });
}
