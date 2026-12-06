import { definePolicy, policyToInput } from '@openbuy/merchant';
import { connection } from 'next/server';
import { accountFromApiKey, accountFromSession, errorResponse, markPolicyRead, overLimit, signedOut, tooManyRequests, unauthorized, updateAccount } from '@/lib/platform';
import { viewPolicy } from '@/lib/policy-preview';

// The account's guardrails.
// GET with the API key: read by the SDK (`account` option), with the store's
// name (`store.name`) and the review setting (`review.mode`, `review.policy`)
// from Settings. Its reads show up as "connected" there.
// GET with the session: the dashboard, which gets the bare policy.
// PUT: saved by the dashboard. Stores pick the change up at their next refresh.
export async function GET(request: Request) {
  await connection(); // live data: never prerender or cache
  const store = await accountFromApiKey(request);
  if (store) {
    // The SDK reads once a minute per server; this leaves room for many servers.
    if (await overLimit(`policy:${store.id}`, 600, 60)) return tooManyRequests(60);
    await markPolicyRead(store.id);
    const storeName = store.profile.storeName;
    return Response.json({
      ...store.policy,
      ...(storeName ? { store: { name: storeName } } : {}),
      review: { mode: store.review, ...(store.reviewPolicy ? { policy: store.reviewPolicy } : {}) },
    });
  }
  const account = await accountFromSession(request);
  return account ? Response.json(account.policy) : unauthorized();
}

export async function PUT(request: Request) {
  const account = await accountFromSession(request);
  if (!account) return signedOut();
  try {
    // Validated by the SDK first: an unusable policy is refused and nothing is saved.
    const policy = definePolicy(await request.json());
    await updateAccount(account.id, { policy: policyToInput(policy) });
    return Response.json(viewPolicy(policy));
  } catch (error) {
    return errorResponse(400, 'invalid_policy', (error as Error).message);
  }
}
