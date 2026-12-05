import { getDemoStore, type DemoStore } from './openbuy';
import { errorResponse } from './platform';

/** Find the demo store a `/api/demo-store/{accountId}/…` request is for. */
export async function storeFor(
  request: Request,
  accountId: string,
): Promise<{ store: DemoStore; basePath: string } | Response> {
  const store = getDemoStore(accountId, new URL(request.url).origin);
  if (!store) return errorResponse(404, 'unknown_account', 'No demo store for this account');
  return { store: await store, basePath: `/api/demo-store/${accountId}` };
}
