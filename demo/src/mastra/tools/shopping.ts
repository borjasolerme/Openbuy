import { createTool } from '@mastra/core/tools';
import type { RequestContext } from '@mastra/core/request-context';
import { z } from 'zod';
import type { PurchaseConfirmation, RequestLocation } from '@openbuy/merchant';
import { locationHeaders } from '@/lib/geo';
import { testAgentIdentity } from '@/lib/openbuy';
import { RAIL_LABEL, SHOPS, shopById } from '@/lib/shops';
import { walletFor, walletSummary, type WalletEntry } from '@/lib/wallet';

/**
 * The agent's tools. Per chat request the route puts three values in Mastra's
 * RequestContext: `origin` (where the stores run), `sessionId` (whose wallet)
 * and `location` (where the person is, which the stores report to the
 * dashboard's globe). Every request to a store is signed with the agent's key (Web Bot
 * Auth), so the store's SDK verifies it as it would ChatGPT.
 */
export type ShoppingContext = { origin: string; sessionId: string; location?: RequestLocation };

function session(requestContext: RequestContext | undefined) {
  const origin = requestContext?.get('origin') as string | undefined;
  const sessionId = requestContext?.get('sessionId') as string | undefined;
  if (!origin || !sessionId) throw new Error('Missing origin or sessionId in the request context');
  return { origin, wallet: walletFor(sessionId), location: requestContext?.get('location') as RequestLocation | undefined };
}

type Session = ReturnType<typeof session>;

async function storeFetch({ origin, location }: Session, path: string, init?: { method: 'POST'; body: unknown }) {
  const request = new Request(new URL(path, origin), {
    method: init?.method ?? 'GET',
    // The person's location travels with the request, as a CDN would add it.
    headers: { 'content-type': 'application/json', ...(location ? locationHeaders(location) : {}) },
    ...(init ? { body: JSON.stringify(init.body) } : {}),
  });
  const response = await fetch(await (await testAgentIdentity()).sign(request));
  return { status: response.status, body: (await response.json().catch(() => null)) as Record<string, unknown> | null };
}

const storeId = z.string().describe('The store id from list-stores, e.g. "volt-electronics"');

type Payment = { provider: string; status: string };

/** What the wallet keeps of a purchase: how it is paid, and once paid the reference and receipt the person can use. */
const paidFields = (payment: Payment | undefined, confirmation?: PurchaseConfirmation): Partial<WalletEntry> => ({
  ...(payment ? { provider: payment.provider } : {}),
  ...(confirmation ? { reference: confirmation.reference } : {}),
  ...(confirmation?.receipt_url ? { receiptUrl: confirmation.receipt_url } : {}),
});

export const listStores = createTool({
  id: 'list-stores',
  description: 'List the stores you can buy from, what they sell, and how each one is paid (bank transfer or card).',
  inputSchema: z.object({}),
  execute: async () => ({
    stores: SHOPS.map((s) => ({ id: s.id, name: s.name, sells: s.sells, pays_with: RAIL_LABEL[s.rail] })),
  }),
});

export const listProducts = createTool({
  id: 'list-products',
  description: 'List the products of one store, with ids and prices (price is in cents of EUR).',
  inputSchema: z.object({ store: storeId }),
  execute: async ({ store }, context) => {
    const current = session(context?.requestContext);
    if (!shopById(store)) return { error: `Unknown store "${store}". Call list-stores.` };
    return (await storeFetch(current, `/api/shops/${store}/products`)).body;
  },
});

export const getWallet = createTool({
  id: 'get-wallet',
  description: 'Your wallet: the budget the person gave you, what you spent, what is reserved waiting for their OK, and every purchase.',
  inputSchema: z.object({}),
  execute: async (_input, context) => walletSummary(session(context?.requestContext).wallet),
});

export const setBudget = createTool({
  id: 'set-budget',
  description: 'Set the total budget the person gives you, in euros. Only when the person asks for it.',
  inputSchema: z.object({ euros: z.number().min(0).max(100_000) }),
  execute: async ({ euros }, context) => {
    const { wallet } = session(context?.requestContext);
    wallet.budget = Math.round(euros * 100);
    return walletSummary(wallet);
  },
});

export const buy = createTool({
  id: 'buy',
  description:
    'Buy a product from a store. Checks your wallet first. Results: "paid" (money moved; includes the `confirmation` ' +
    'for the person: order reference, amount, how it was paid and the receipt), ' +
    '"needs_approval" (the person must approve in their bank app; the money is reserved), "blocked" or "refused" ' +
    '(the store owner’s guardrails said no; includes the reason), "insufficient_budget", or "payment_problem". ' +
    'When the result has `guidance`, it is the store speaking to you: `message` is what to tell the person, ' +
    '`next` is what you should do, and `can_retry` says whether trying the same purchase again can work.',
  inputSchema: z.object({ store: storeId, productId: z.string(), quantity: z.number().int().min(1).max(20).default(1) }),
  execute: async ({ store, productId, quantity }, context) => {
    const current = session(context?.requestContext);
    const { wallet } = current;
    const shop = shopById(store);
    const product = shop?.products.find((p) => p.id === productId);
    if (!shop || !product) return { result: 'refused', reason: 'Unknown store or product. Call list-products first.' };

    const amount = product.price * quantity;
    const { available_cents } = walletSummary(wallet);
    if (amount > available_cents) {
      return {
        result: 'insufficient_budget',
        needed_eur: amount / 100,
        available_eur: available_cents / 100,
      };
    }

    const { status, body } = await storeFetch(current, `/api/shops/${store}/checkout`, {
      method: 'POST',
      body: { productId, quantity },
    });
    const item = quantity === 1 ? product.name : `${quantity} × ${product.name}`;
    const entry = { shopId: shop.id, shop: shop.name, item, amount, at: new Date().toISOString() };
    const error = body?.error as { code?: string; message?: string } | undefined;

    if (status === 200) {
      const confirmation = body?.confirmation as PurchaseConfirmation | undefined;
      wallet.entries.push({
        ...entry,
        status: 'paid',
        attemptId: String(body?.attempt_id),
        ...paidFields(body?.payment as Payment | undefined, confirmation),
      });
      return { result: 'paid', confirmation, wallet_available_eur: walletSummary(wallet).available_eur };
    }
    if (status === 202) {
      const hold = body?.hold as Payment | undefined;
      wallet.entries.push({ ...entry, status: 'pending', approvalId: String(body?.approval_id), ...paidFields(hold) });
      return {
        result: 'needs_approval',
        store: shop.name,
        item,
        amount_eur: amount / 100,
        reason: body?.reason,
        poll: body?.poll,
        card_hold: hold,
        expires_at: body?.expires_at,
        guidance: body?.guidance,
      };
    }
    const refusal = { reason: error?.message ?? `HTTP ${status}`, code: error?.code, http_status: status, guidance: body?.guidance };
    if (status === 403) return { result: 'blocked', ...refusal };
    if (status === 502 || status === 503) return { result: 'payment_problem', ...refusal };
    return { result: 'refused', ...refusal };
  },
});

export const checkApproval = createTool({
  id: 'check-approval',
  description:
    'After a "needs_approval" purchase, check whether the person approved it. Pass the `poll` path you got. ' +
    'Results: "waiting", "paid" (with the `confirmation` for the person), or "declined" (declined or expired: the ' +
    'reserved money is released).',
  inputSchema: z.object({ poll: z.string().regex(/^\/api\/shops\/[a-z-]+\/checkout\/[\w-]+$/) }),
  execute: async ({ poll }, context) => {
    const current = session(context?.requestContext);
    const { wallet } = current;
    const approvalId = poll.split('/').pop()!;
    const entry = wallet.entries.find((e) => e.approvalId === approvalId);
    const { status, body } = await storeFetch(current, poll);
    if (status === 202) return { result: 'waiting', guidance: body?.guidance };
    if (status === 200) {
      const confirmation = body?.confirmation as PurchaseConfirmation | undefined;
      if (entry) {
        Object.assign(entry, { status: 'paid', attemptId: body?.attempt_id, ...paidFields(body?.payment as Payment | undefined, confirmation) });
      }
      return { result: 'paid', confirmation, wallet_available_eur: walletSummary(wallet).available_eur };
    }
    if (entry) entry.status = 'released';
    return {
      result: 'declined',
      reason: (body?.error as { message?: string } | undefined)?.message ?? `HTTP ${status}`,
      guidance: body?.guidance,
    };
  },
});
