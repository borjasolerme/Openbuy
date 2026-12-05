import { getDemoStore, getShopStore, type DemoStore } from './openbuy';
import { DEMO_ACCOUNT_ID, errorResponse } from './platform';
import { SHOPS } from './shops';

type Found = { store: DemoStore; basePath: string } | Response;

/** Find the demo store a `/api/demo-store/{accountId}/…` request is for. */
export async function storeFor(request: Request, accountId: string): Promise<Found> {
  const store = getDemoStore(accountId, new URL(request.url).origin);
  if (!store) return errorResponse(404, 'unknown_account', 'No demo store for this account');
  return { store: await store, basePath: `/api/demo-store/${accountId}` };
}

/** Find the test shop a `/api/shops/{shopId}/…` request is for. */
export async function shopFor(request: Request, shopId: string): Promise<Found> {
  const store = getShopStore(shopId, new URL(request.url).origin);
  if (!store) return errorResponse(404, 'unknown_shop', 'No such shop. Try "bank" or "card".');
  return { store: await store, basePath: `/api/shops/${shopId}` };
}

/**
 * The store of an account that handled one attempt, for the dashboard's
 * receipt and transaction log. The demo account has several: its own demo
 * store and the stores the shopping agent buys from.
 */
export async function storeForAttempt(request: Request, accountId: string, attemptId: string): Promise<Found> {
  const found = await storeFor(request, accountId);
  if (found instanceof Response || accountId !== DEMO_ACCOUNT_ID) return found;
  const origin = new URL(request.url).origin;
  for (const shop of SHOPS) {
    const store = await getShopStore(shop.id, origin);
    if (!store) continue;
    if (store.receipts.has(attemptId) || (await store.openbuy.listDecisions(1_000)).some((d) => d.attemptId === attemptId)) {
      return { store, basePath: `/api/shops/${shop.id}` };
    }
  }
  return found;
}
