// Typechecks the code shown in the READMEs.
import {
  approvalResponse, confirmationFor, createOpenbuy, decideCheckout, definePolicy, explainDecision, generateReceiptKey, guidanceFor, jevReviewer, money, policyToCode, policyToInput, rejectResponse, verifyReceipt,
} from '../../src/index.ts';

const policy = definePolicy({
  version: '2026-12',
  verified: { autoApproveMax: money(300), blockAbove: money(500), monthlyLimit: money(1000), dailyLimit: money(600), alwaysAsk: false },
  unknown: 'block',
  agents: { 'chatgpt.com': { autoApproveMax: money(100) }, 'some-bot': 'block' },
  currencies: ['EUR'],
  approvalTimeoutMs: 10 * 60_000,
  badSignatureWhileBrowsing: 'allow',
  rateLimit: { max: 5, windowMs: 10_000, blockMs: 60_000 },
});
decideCheckout(policy, { agent: 'verified', amount: money(340), currency: 'EUR' });
definePolicy({ verified: { blockAbove: null, monthlyLimit: null }, rateLimit: false });

const { privateJwk, publicJwk } = await generateReceiptKey();
const openbuy = createOpenbuy({
  merchant: 'Your business',
  trustedAgents: [{ name: 'chatgpt.com', origin: 'https://chatgpt.com' }, { name: 'visa-agents', network: 'visa', directoryUrl: 'https://example.test' }],
  policy,
  receiptSigningKey: privateJwk,
  onDecision: (decision) => console.log(explainDecision(decision)),
});

createOpenbuy({
  merchant: 'Your business',
  account: { apiKey: 'ob_test_x', endpoint: 'https://your-openbuy-endpoint', refreshMs: 60_000, timeoutMs: 2_000 },
  trustedAgents: [{ name: 'chatgpt.com', origin: 'https://chatgpt.com' }],
  policy: { verified: { autoApproveMax: money(100) } },
});

createOpenbuy({
  merchant: 'Your business',
  trustedAgents: [{ name: 'shopping-agent', profile: 'https://agent.example/.well-known/ucp' }],
  mandateIssuers: [{ name: 'Your wallet', keys: [{ kty: 'EC', crv: 'P-256', x: 'x', y: 'y' }] }],
});
openbuy.updatePolicy({ verified: { autoApproveMax: money(400), blockAbove: null } });
policyToCode(openbuy.policy);
definePolicy(policyToInput(openbuy.policy));

export async function POST(request: Request) {
  const decision = await openbuy.evaluate(request, {
    amount: 34_000,
    ip: request.headers.get('x-forwarded-for') ?? undefined,
    description: 'Noise-cancelling headphones',
    location: { country: 'US', city: 'San Francisco', lat: 37.77, lon: -122.42 },
  });
  if (decision.outcome === 'reject') return rejectResponse(decision);
  if (decision.outcome === 'needs_approval') {
    const approval = await openbuy.requestApproval(decision);
    await openbuy.resolveApproval(approval.id, 'approved', { method: 'bank-challenge' });
    const current = await openbuy.getApproval(approval.id);
    const signed = await openbuy.issueReceipt(decision, { priceCharged: 34_000, paymentRef: 'pi_123', paymentProvider: 'stripe', approval });
    await verifyReceipt(signed, publicJwk);
    openbuy.disputeEvidence(signed);
    return approvalResponse(current ?? approval);
  }
  await openbuy.recordSpend(decision);
  return Response.json({ status: 'approved' });
}

// Review and guidance
const reviewed = createOpenbuy({
  merchant: 'Your business',
  review: {
    mode: 'decide',
    reviewer: jevReviewer({ apiKey: 'or_x', model: 'typesafe/jev-1.14' }),
    policy: 'Gift cards and phones are often resold. Orders above 400 EUR at night are unusual for us.',
  },
});
// Your own reviewer: any function that answers named questions with probabilities.
createOpenbuy({
  merchant: 'Your business',
  review: { mode: 'advise', reviewer: async () => ({ model: 'my-model', answers: { resale: 0.02, burst: 0.01 } }) },
});
const unclear = await reviewed.evaluate(new Request('https://store.test/checkout', { method: 'POST' }), { amount: 34_000 });
if (unclear.outcome === 'needs_approval') {
  const pending = await reviewed.requestApproval(unclear);
  Response.json({ status: 'needs_approval', approval_id: pending.id, guidance: guidanceFor(unclear) }, { status: 202 });
}

// Confirmation after a payment
const bought = await openbuy.evaluate(new Request('https://store.test/checkout', { method: 'POST' }), { amount: 1_500, description: 'USB-C cable' });
if (bought.outcome === 'allow') {
  const paidReceipt = await openbuy.issueReceipt(bought, { priceCharged: 1_500, paymentRef: 'pi_x', paymentProvider: 'stripe' });
  Response.json({
    status: 'approved',
    confirmation: confirmationFor(paidReceipt, { paidWith: 'card', receiptUrl: `https://store.example/receipts/${paidReceipt.receipt.attemptId}` }),
  });
}
