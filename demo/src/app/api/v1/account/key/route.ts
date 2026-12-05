import { accountFromRequest, rotateKey, unauthorized } from '@/lib/platform';

// POST: replace the account's API key. The old key stops working at once, so
// the store must get the new one (OPENBUY_API_KEY) before its next request.
export async function POST(request: Request) {
  const account = accountFromRequest(request);
  if (!account) return unauthorized();
  const rotated = rotateKey(account.id);
  return rotated ? Response.json({ apiKey: rotated.apiKey }) : unauthorized();
}
