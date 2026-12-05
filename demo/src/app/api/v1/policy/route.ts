import { definePolicy, policyToInput } from '@openbuy/merchant';
import { connection } from 'next/server';
import { accountFromRequest, errorResponse, getPolicy, markPolicyRead, setPolicy, unauthorized } from '@/lib/platform';
import { viewPolicy } from '@/lib/policy-preview';

// The account's guardrails.
// GET: read by the SDK (`account` option) and by the dashboard.
// PUT: saved by the dashboard. Stores pick the change up at their next refresh.
//
// The SDK also gets the store's name (`store.name`) and the review setting
// (`review.mode`, `review.policy`) from Settings, and its reads show up as "connected" there. The dashboard identifies itself
// (x-openbuy-client: dashboard) and gets the bare policy.
export async function GET(request: Request) {
  await connection(); // live data: never prerender or cache
  const account = accountFromRequest(request);
  if (!account) return unauthorized();
  const policy = getPolicy(account.id);
  if (request.headers.get('x-openbuy-client') === 'dashboard') return Response.json(policy);
  markPolicyRead(account.id);
  const storeName = account.profile?.storeName;
  return Response.json({
    ...policy,
    ...(storeName ? { store: { name: storeName } } : {}),
    review: { mode: account.review ?? 'off', ...(account.reviewPolicy ? { policy: account.reviewPolicy } : {}) },
  });
}

export async function PUT(request: Request) {
  const account = accountFromRequest(request);
  if (!account) return unauthorized();
  try {
    // Validated by the SDK first: an unusable policy is refused and nothing is saved.
    const policy = definePolicy(await request.json());
    setPolicy(account.id, policyToInput(policy));
    return Response.json(viewPolicy(policy));
  } catch (error) {
    return errorResponse(400, 'invalid_policy', (error as Error).message);
  }
}
