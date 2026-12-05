import { createOpenbuy, generateReceiptKey, type Openbuy, type PurchaseConfirmation, type SignedReceipt } from '@openbuy/merchant';
import { createTestAgent, type TestAgent } from '@openbuy/merchant/testing';
import { obpRail, simulatedRail, stripeRail } from './payments/rails';
import type { Payment, PaymentRail } from './payments/types';
import { accountById, DEMO_ACCOUNT_ID } from './platform';
import { MERCHANT, PRODUCTS, type Product } from './products';
import { shopById } from './shops';

/**
 * A demo store: a small store that uses the SDK exactly as a customer would,
 * connected to an Openbuy account with that account's API key, so its
 * guardrails and activity are the account's.
 */
export interface DemoStore {
  merchant: string;
  products: Product[];
  openbuy: Openbuy;
  /** How the store takes the money once the SDK says yes. */
  rail: PaymentRail;
  /** A trusted agent of the store's own (Web Bot Auth), for tests. */
  agent: TestAgent;
  /** Receipts and payments by attempt id. In memory: the demo stores have no database. */
  receipts: Map<string, SignedReceipt>;
  payments: Map<string, Payment>;
  /** What the shopper is told about each paid purchase, by attempt id. */
  confirmations: Map<string, PurchaseConfirmation>;
  /** The page where a shopper sees the receipt of an attempt, if this store has one. */
  receiptPath?: (attemptId: string) => string;
  /** Money held while the person decides (Stripe authorizations), by approval id. */
  holds: Map<string, Payment>;
}

const globalForDemo = globalThis as typeof globalThis & {
  openbuyDemoStores?: Map<string, Promise<DemoStore>>;
  /** The SDK build the stores were created with. */
  openbuySdk?: typeof createOpenbuy;
  openbuyTestAgent?: Promise<TestAgent>;
};

/**
 * The shopping agent's identity (the chat on /agent): it signs its requests
 * with Web Bot Auth, and every demo store trusts it, like a store trusts ChatGPT.
 */
export const testAgentIdentity = () =>
  (globalForDemo.openbuyTestAgent ??= createTestAgent({ origin: 'https://agent.openbuy.dev', name: 'Openbuy shopping agent' }));

/**
 * The SDK's requests to the platform, always with the account's current key,
 * so the demo store keeps working after the key is rotated in Settings. (A real
 * store gets the new key through its environment.)
 */
const withCurrentKey =
  (accountId: string): typeof fetch =>
  (input, init) => {
    const headers = new Headers(init?.headers);
    const apiKey = accountById(accountId)?.apiKey;
    if (apiKey) headers.set('authorization', `Bearer ${apiKey}`);
    return fetch(input, { ...init, headers });
  };

async function createDemoStore(
  accountId: string,
  apiKey: string,
  origin: string,
  merchant: string,
  products: Product[],
  rail: PaymentRail,
  receiptPath?: DemoStore['receiptPath'],
): Promise<DemoStore> {
  const agent = await createTestAgent({ origin: 'https://demo-agent.openbuy.dev', name: 'Demo agent' });
  const testAgent = await testAgentIdentity();
  const { privateJwk } = await generateReceiptKey();
  const openbuy = createOpenbuy({
    merchant,
    // The account's guardrails, from the dashboard, refreshed every 2 s so a
    // change is visible at once in the demo. A real store can keep the default minute.
    account: { apiKey, endpoint: origin, refreshMs: 2_000 },
    fetch: withCurrentKey(accountId),
    trustedAgents: [agent.trusted({ keys: true }), testAgent.trusted({ keys: true })],
    receiptSigningKey: privateJwk,
  });
  return {
    merchant,
    products,
    openbuy,
    rail,
    agent,
    receipts: new Map(),
    payments: new Map(),
    confirmations: new Map(),
    holds: new Map(),
    ...(receiptPath ? { receiptPath } : {}),
  };
}

// One store per key for the whole server process, kept across hot reloads in dev.
// The stores are rebuilt whenever the SDK itself is reloaded (a new `createOpenbuy`), so a store
// never keeps running an older build of the SDK after it was rebuilt.
if (globalForDemo.openbuySdk !== createOpenbuy) {
  globalForDemo.openbuySdk = createOpenbuy;
  globalForDemo.openbuyDemoStores = new Map();
}
const stores = globalForDemo.openbuyDemoStores!;

function storeOnce(key: string, create: () => Promise<DemoStore>): Promise<DemoStore> {
  let store = stores.get(key);
  if (!store) {
    store = create();
    store.catch(() => stores.delete(key));
    stores.set(key, store);
  }
  return store;
}

/** The account's demo store (simulated payment), used by the CLI agent in demo/agent. Undefined for an unknown account. */
export function getDemoStore(accountId: string, origin: string): Promise<DemoStore> | undefined {
  const account = accountById(accountId);
  if (!account) return undefined;
  return storeOnce(account.id, () => createDemoStore(account.id, account.apiKey, origin, MERCHANT, PRODUCTS, simulatedRail));
}

/** One of the agent's stores (pays with OBP or Stripe), connected to the demo account. Undefined for an unknown shop. */
export function getShopStore(shopId: string, origin: string): Promise<DemoStore> | undefined {
  const shop = shopById(shopId);
  const account = accountById(DEMO_ACCOUNT_ID);
  if (!shop || !account) return undefined;
  const rail = shop.rail === 'obp' ? obpRail(shop.name) : stripeRail(shop.name);
  return storeOnce(`shop:${shop.id}`, () => createDemoStore(account.id, account.apiKey, origin, shop.name, shop.products, rail, (attemptId) => `/receipt/${shop.id}/${attemptId}`));
}
