import { accountForEmail, errorResponse } from '@/lib/platform';

// Sign up / sign in to the platform: returns the account and its API key for an email.
// DEMO ONLY: the login is client-side, so this trusts the email it is given. A real
// platform creates the account at signup and returns the key only to that signed-in user.
export async function POST(request: Request) {
  const { email } = (await request.json().catch(() => ({}))) as { email?: unknown };
  if (typeof email !== 'string' || !email.includes('@')) return errorResponse(400, 'bad_request', 'Send { email }');
  const account = accountForEmail(email);
  return Response.json({ accountId: account.id, apiKey: account.apiKey, profile: account.profile ?? {} });
}
