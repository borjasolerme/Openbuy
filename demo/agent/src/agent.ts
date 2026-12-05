import { Agent } from '@mastra/core/agent';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';

// The demo account's store. Point STORE_URL at any store that uses the SDK.
export const STORE_URL = process.env.STORE_URL ?? 'http://localhost:3000/api/demo-store/acct_demo/';

// TODO: sign every request the way ChatGPT does (Web Bot Auth: Signature-Agent,
// Signature-Input and Signature headers) and publish our own key directory.
async function storeFetch(path: string, init?: RequestInit) {
  const res = await fetch(new URL(path, STORE_URL), init);
  return { status: res.status, body: await res.json() };
}

const listProducts = createTool({
  id: 'list-products',
  description: 'List the products of the store with their prices in cents (EUR).',
  inputSchema: z.object({}),
  execute: async () => storeFetch('products'),
});

const checkout = createTool({
  id: 'checkout',
  description: 'Buy one product from the store.',
  inputSchema: z.object({ productId: z.string() }),
  execute: async ({ productId }) =>
    storeFetch('checkout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ productId }),
    }),
});

const checkApproval = createTool({
  id: 'check-approval',
  description:
    'After a checkout answered 202 (needs_approval), check whether the person approved. ' +
    'Pass the `poll` path from that answer. 202 means still waiting, 200 approved, 402 declined or expired.',
  inputSchema: z.object({ poll: z.string() }),
  execute: async ({ poll }) => storeFetch(poll),
});

export const shoppingAgent = new Agent({
  id: 'openbuy-demo-agent',
  name: 'Openbuy demo agent',
  instructions:
    'You buy things in an online store for a person. List the products, pick the one the person asked for, ' +
    'and check out. If the store answers 202, the person has to approve in their bank: say so, and check the ' +
    'approval once. Report the HTTP status and what the store answered.',
  model: process.env.OPENBUY_AGENT_MODEL ?? 'anthropic/claude-opus-5-5',
  tools: { listProducts, checkout, checkApproval },
});
