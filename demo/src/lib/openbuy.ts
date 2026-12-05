import { createOpenbuy, generateReceiptKey, type Openbuy, type SignedReceipt } from '@openbuy/merchant';
import { createTestAgent, type TestAgent } from '@openbuy/merchant/testing';
import { accountById } from './platform';
import { MERCHANT } from './products';

/**
 * The demo store: a small store that uses the SDK exactly as a customer would,
 * connected to an Openbuy account with that account's API key. Each account
 * gets its own copy, so its guardrails and activity are its own.
 */
export interface DemoStore {
  openbuy: Openbuy;
  /** A trusted agent that signs like ChatGPT does (Web Bot Auth), for "Buy signed". */
  agent: TestAgent;
  /** Receipts by attempt id. In memory: the demo store has no database. */
  receipts: Map<string, SignedReceipt>;
}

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

async function createDemoStore(accountId: string, apiKey: string, origin: string): Promise<DemoStore> {
  const agent = await createTestAgent({ origin: 'https://demo-agent.openbuy.dev', name: 'Demo agent' });
  const { privateJwk } = await generateReceiptKey();
  const openbuy = createOpenbuy({
    merchant: MERCHANT,
    // The account's guardrails, from the dashboard, refreshed every 2 s so a
    // change is visible at once in the demo. A real store can keep the default minute.
    account: { apiKey, endpoint: origin, refreshMs: 2_000 },
    fetch: withCurrentKey(accountId),
    trustedAgents: [agent.trusted({ keys: true })],
    receiptSigningKey: privateJwk,
  });
  return { openbuy, agent, receipts: new Map() };
}

// One store per account for the whole server process, kept across hot reloads in dev.
const globalForDemo = globalThis as typeof globalThis & { openbuyDemoStores?: Map<string, Promise<DemoStore>> };
const stores = (globalForDemo.openbuyDemoStores ??= new Map());

/** The demo store of an account, or undefined for an unknown account. */
export function getDemoStore(accountId: string, origin: string): Promise<DemoStore> | undefined {
  const account = accountById(accountId);
  if (!account) return undefined;
  let store = stores.get(account.id);
  if (!store) {
    store = createDemoStore(account.id, account.apiKey, origin);
    stores.set(account.id, store);
  }
  return store;
}
