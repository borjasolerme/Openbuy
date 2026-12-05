import { createOpenbuy, definePolicy, generateReceiptKey, money, type Openbuy, type SignedReceipt } from '@openbuy/merchant';
import { createTestAgent, type TestAgent } from '@openbuy/merchant/testing';
import { MERCHANT } from './products';

/**
 * The demo store's rules, set in code. This is the part a store writes:
 * how much to accept, and when to ask the person.
 */
export const POLICY = definePolicy({
  version: 'demo-2026-12',
  // Agents whose signature verifies.
  verified: {
    autoApproveMax: money(300), // up to €300: pay at once
    blockAbove: money(500), // above €500: blocked. In between: ask the person
    monthlyLimit: money(1000),
  },
  // Agents that send no signature (Claude today): never without asking, and lower limits.
  unknown: {
    autoApproveMax: money(0),
    blockAbove: money(300),
    monthlyLimit: money(300),
  },
  currencies: ['EUR'],
  approvalTimeoutMs: 10 * 60_000, // 402 if the person doesn't answer in 10 minutes
  rateLimit: { max: 5, windowMs: 10_000, blockMs: 60_000 },
});

interface Demo {
  openbuy: Openbuy;
  /** A trusted agent that signs like ChatGPT does (Web Bot Auth), for the "Buy signed" button. */
  agent: TestAgent;
  /** Receipts by attempt id. In memory: the demo has no database. */
  receipts: Map<string, SignedReceipt>;
}

async function createDemo(): Promise<Demo> {
  const agent = await createTestAgent({ origin: 'https://demo-agent.openbuy.dev', name: 'Demo agent' });
  const { privateJwk } = await generateReceiptKey();
  const openbuy = createOpenbuy({
    merchant: MERCHANT,
    policy: POLICY,
    trustedAgents: [agent.trusted({ keys: true })],
    receiptSigningKey: privateJwk,
  });
  return { openbuy, agent, receipts: new Map() };
}

// One SDK client for the whole server process. Its state (limits, approvals,
// the attempt log) is in memory, so keep it across hot reloads in dev.
// After changing POLICY, restart the dev server.
const globalForDemo = globalThis as typeof globalThis & { openbuyDemo?: Promise<Demo> };

export const getDemo = (): Promise<Demo> => (globalForDemo.openbuyDemo ??= createDemo());
