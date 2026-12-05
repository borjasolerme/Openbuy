/** Code shown on the homepage and the SDK page. Kept in one place so they can't drift apart. */

export const SDK_PACKAGE = '@openbuy/merchant';
export const SDK_REPO_URL = 'https://github.com/borjasolerme/Openbuy/tree/main/packages/merchant';

export const INSTALL_SNIPPET = `npm install ${SDK_PACKAGE}`;

export const CHECKOUT_SNIPPET = `import { approvalResponse, rejectResponse } from '@openbuy/merchant';
import { openbuy } from './openbuy';

export async function POST(request: Request) {
  const decision = await openbuy.evaluate(request, {
    amount: 34_000, // your price, in cents
  });

  if (decision.outcome === 'reject') return rejectResponse(decision); // 401, 403 or 429
  if (decision.outcome === 'needs_approval') {
    const approval = await openbuy.requestApproval(decision); // see "Ask the person"
    return approvalResponse(approval); // 202
  }
  // decision.outcome === 'allow': charge now.
  return Response.json({ status: 'approved' });
}`;

export const DEBUG_SNIPPET = `import { createOpenbuy, explainDecision } from '@openbuy/merchant';

createOpenbuy({
  merchant: 'Demo store',
  onDecision: (decision) => console.log(explainDecision(decision)),
});`;

export const TEST_SNIPPET = `import { createOpenbuy } from '@openbuy/merchant';
import { createTestAgent } from '@openbuy/merchant/testing';

const agent = await createTestAgent();
const openbuy = createOpenbuy({
  merchant: 'Demo store',
  trustedAgents: [agent.trusted({ keys: true })],
});

const request = new Request('https://store.test/checkout', { method: 'POST' });
const decision = await openbuy.evaluate(await agent.sign(request), { amount: 20_000 });
// decision.outcome === 'allow'`;

export const POLICY_SNIPPET = `import { createOpenbuy, definePolicy, money } from '@openbuy/merchant';

const policy = definePolicy({
  version: '2026-12',
  verified: {
    autoApproveMax: money(300), // up to €300: pay at once
    blockAbove: money(500),     // above €500: blocked. In between: ask the person
    monthlyLimit: money(1000),
  },
  unknown: 'block',             // or lower limits for agents that don't sign
  agents: { 'chatgpt.com': { autoApproveMax: money(100) } },
  currencies: ['EUR'],
});

export const openbuy = createOpenbuy({
  merchant: 'Demo store',
  policy,
  trustedAgents: [{ name: 'chatgpt.com', origin: 'https://chatgpt.com' }],
});`;

export const APPROVAL_SNIPPET = `// decision.outcome === 'needs_approval'
const approval = await openbuy.requestApproval(decision);   // expires in 10 minutes

// When the person answers (your bank challenge, 3-D Secure, your own page):
await openbuy.resolveApproval(approval.id, 'approved');     // or 'declined'

// When the agent asks again:
const current = await openbuy.getApproval(approval.id);
return approvalResponse(current);   // 202 pending · 402 declined or expired · 200 approved`;
