import { Agent } from '@mastra/core/agent';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';

export const STORE_URL = process.env.STORE_URL ?? 'http://localhost:3000';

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
  execute: async () => storeFetch('/api/products'),
});

const checkout = createTool({
  id: 'checkout',
  description: 'Buy one product from the store.',
  inputSchema: z.object({ productId: z.string() }),
  execute: async ({ productId }) =>
    storeFetch('/api/checkout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ productId }),
    }),
});

export const shoppingAgent = new Agent({
  id: 'openbuy-demo-agent',
  name: 'Openbuy demo agent',
  instructions:
    'You buy things in an online store for a person. List the products, pick the one the person asked for, ' +
    'and check out. Report the HTTP status and what the store answered.',
  model: process.env.OPENBUY_AGENT_MODEL ?? 'anthropic/claude-opus-5-5',
  tools: { listProducts, checkout },
});
