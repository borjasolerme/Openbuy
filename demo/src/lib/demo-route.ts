import { getDemoStore, getShopStore, type DemoStore } from './openbuy';
import { errorResponse } from './platform';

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
