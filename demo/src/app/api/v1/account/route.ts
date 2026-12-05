import { connection } from 'next/server';
import { cityByName } from '@/lib/cities';
import { REVIEW_MODES } from '@openbuy/merchant';
import { accountFromRequest, connectionOf, errorResponse, setProfile, setReviewMode, setReviewPolicy, unauthorized, type Account } from '@/lib/platform';
import { reviewModelName } from '@/lib/review-model';

const MAX_NAME = 60;
const MAX_REVIEW_POLICY = 500;

const view = (account: Account) => ({
  id: account.id,
  email: account.email,
  createdAt: account.createdAt,
  profile: account.profile ?? {},
  review: { mode: account.review ?? 'off', model: reviewModelName(), policy: account.reviewPolicy ?? '' },
  connection: connectionOf(account.id),
});

// The dashboard's Settings. GET: the account, its store profile and whether its
// SDK is connected. PUT { storeName, city }: save the store profile.
// PUT { review }: switch the decision model for unclear checkouts (off, advise, decide).
// PUT { reviewPolicy }: what looks suspicious in this store, for the decision model to read.
export async function GET(request: Request) {
  await connection();
  const account = accountFromRequest(request);
  if (!account) return unauthorized();
  return Response.json(view(account));
}

export async function PUT(request: Request) {
  const account = accountFromRequest(request);
  if (!account) return unauthorized();
  const body = (await request.json().catch(() => ({}))) as { storeName?: unknown; city?: unknown; review?: unknown; reviewPolicy?: unknown };
  if ('review' in body) {
    const mode = REVIEW_MODES.find((m) => m === body.review);
    if (!mode) return errorResponse(400, 'bad_request', `review: one of ${REVIEW_MODES.join(', ')}`);
    const saved = setReviewMode(account.id, mode);
    return saved ? Response.json(view(saved)) : unauthorized();
  }
  if ('reviewPolicy' in body) {
    const policy = typeof body.reviewPolicy === 'string' ? body.reviewPolicy.trim() : '';
    if (policy.length > MAX_REVIEW_POLICY) {
      return errorResponse(400, 'bad_request', `The note can be at most ${MAX_REVIEW_POLICY} characters`);
    }
    const saved = setReviewPolicy(account.id, policy);
    return saved ? Response.json(view(saved)) : unauthorized();
  }
  const storeName = typeof body.storeName === 'string' ? body.storeName.trim() : '';
  const city = typeof body.city === 'string' ? body.city : '';
  if (storeName.length > MAX_NAME) return errorResponse(400, 'bad_request', `The store name can be at most ${MAX_NAME} characters`);
  if (city && !cityByName(city)) return errorResponse(400, 'bad_request', 'Unknown city');
  const saved = setProfile(account.id, { ...(storeName ? { storeName } : {}), ...(city ? { city } : {}) });
  return saved ? Response.json(view(saved)) : unauthorized();
}
