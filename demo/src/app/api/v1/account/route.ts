import { connection } from 'next/server';
import { cityByName } from '@/lib/cities';
import { accountFromRequest, connectionOf, errorResponse, setProfile, unauthorized, type Account } from '@/lib/platform';

const MAX_NAME = 60;

const view = (account: Account) => ({
  id: account.id,
  email: account.email,
  createdAt: account.createdAt,
  profile: account.profile ?? {},
  connection: connectionOf(account.id),
});

// The dashboard's Settings. GET: the account, its store profile and whether its
// SDK is connected. PUT { storeName, city }: save the store profile.
export async function GET(request: Request) {
  await connection();
  const account = accountFromRequest(request);
  if (!account) return unauthorized();
  return Response.json(view(account));
}

export async function PUT(request: Request) {
  const account = accountFromRequest(request);
  if (!account) return unauthorized();
  const body = (await request.json().catch(() => ({}))) as { storeName?: unknown; city?: unknown };
  const storeName = typeof body.storeName === 'string' ? body.storeName.trim() : '';
  const city = typeof body.city === 'string' ? body.city : '';
  if (storeName.length > MAX_NAME) return errorResponse(400, 'bad_request', `Store name: at most ${MAX_NAME} characters`);
  if (city && !cityByName(city)) return errorResponse(400, 'bad_request', 'Unknown city');
  const saved = setProfile(account.id, { ...(storeName ? { storeName } : {}), ...(city ? { city } : {}) });
  return saved ? Response.json(view(saved)) : unauthorized();
}
