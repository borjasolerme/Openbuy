import { accountFromSession, createApiKey, signedOut } from '@/lib/platform';

// POST: create the account's API key, replacing the old one, which stops
// working at once. The key is in this response only: Openbuy keeps its hash.
export async function POST(request: Request) {
  const account = await accountFromSession(request);
  if (!account) return signedOut();
  const apiKey = await createApiKey(account.id);
  return Response.json({ apiKey, keyHint: apiKey.slice(-4) });
}
