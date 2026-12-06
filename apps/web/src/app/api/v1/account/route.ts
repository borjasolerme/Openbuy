import { connection } from 'next/server';
import { REVIEW_MODES } from '@openbuy/merchant';
import { cityByName } from '@/lib/cities';
import { accountFromSession, errorResponse, signedOut, updateAccount, type Account } from '@/lib/platform';
import { reviewModelName } from '@/lib/review-model';

const MAX_NAME = 60;
const MAX_REVIEW_POLICY = 500;

const view = (account: Account) => ({
  id: account.id,
  email: account.email,
  createdAt: account.createdAt,
  keyHint: account.keyHint,
  profile: account.profile,
  review: { mode: account.review, model: reviewModelName(), policy: account.reviewPolicy ?? '' },
  connection: account.connection,
});

// The dashboard's Settings, for the signed-in user. GET: the account, its
// store profile and whether its SDK is connected. PUT { storeName, city }:
// save the store profile. PUT { review }: switch the decision model for
// unclear checkouts (off, advise, decide). PUT { reviewPolicy }: what looks
// suspicious in this store, for the decision model to read.
export async function GET(request: Request) {
  await connection();
  const account = await accountFromSession(request);
  if (!account) return signedOut();
  return Response.json(view(account));
}

export async function PUT(request: Request) {
  const account = await accountFromSession(request);
  if (!account) return signedOut();
  const body = (await request.json().catch(() => ({}))) as { storeName?: unknown; city?: unknown; review?: unknown; reviewPolicy?: unknown };
  const save = async (patch: Parameters<typeof updateAccount>[1]) => {
    const saved = await updateAccount(account.id, patch);
    return saved ? Response.json(view(saved)) : signedOut();
  };
  if ('review' in body) {
    const mode = REVIEW_MODES.find((m) => m === body.review);
    if (!mode) return errorResponse(400, 'bad_request', `review: one of ${REVIEW_MODES.join(', ')}`);
    return save({ review: mode });
  }
  if ('reviewPolicy' in body) {
    const policy = typeof body.reviewPolicy === 'string' ? body.reviewPolicy.trim() : '';
    if (policy.length > MAX_REVIEW_POLICY) return errorResponse(400, 'bad_request', `The note can be at most ${MAX_REVIEW_POLICY} characters`);
    return save({ reviewPolicy: policy || null });
  }
  const storeName = typeof body.storeName === 'string' ? body.storeName.trim() : '';
  const city = typeof body.city === 'string' ? body.city : '';
  if (storeName.length > MAX_NAME) return errorResponse(400, 'bad_request', `The store name can be at most ${MAX_NAME} characters`);
  if (city && !cityByName(city)) return errorResponse(400, 'bad_request', 'Unknown city');
  return save({ storeName: storeName || null, city: city || null });
}
