/**
 * @openbuy/merchant — the SDK a store installs to accept purchases from AI agents.
 *
 * It answers five questions about every request, whatever protocol it uses:
 * who is the agent, which customer is it acting for, what did the person
 * authorize, how is the checkout done, and what does it pay with.
 */
export { createOpenbuy, detectStage, rejectResponse } from './openbuy.ts';
export type { EvaluateOptions, Openbuy, OpenbuyOptions } from './openbuy.ts';

// Policy: how much to accept and when to ask the person
export { decideCheckout, DEFAULT_POLICY, definePolicy, money, policyToCode, policyToInput } from './policy.ts';
export type {
  AgentLimits,
  AgentLimitsInput,
  CheckoutFacts,
  CheckoutRuling,
  Policy,
  PolicyInput,
  RateLimitOptions,
} from './policy.ts';

// Asking the person
export { approvalResponse, approvalStatusAt } from './approvals.ts';
export type { Approval, ApprovalStatus } from './approvals.ts';

// Telling the agent: what happened, what to say to the person, what to do next
export { approvalGuidance, guidanceFor } from './guidance.ts';
export type { AgentGuidance } from './guidance.ts';

// Review: an optional decision model for the unclear cases (Jev, or any chat model)
export { chatReviewer, jevReviewer, REVIEW_MODES, reviewSignals, reviewVerdict } from './review.ts';
export type {
  ChatReviewerOptions,
  JevReviewerOptions,
  ReviewCause,
  Reviewer,
  ReviewMode,
  ReviewOption,
  ReviewOptions,
  ReviewResult,
  ReviewSignals,
  ReviewVerdict,
} from './review.ts';

export type {
  AgentIdentity,
  CheckoutIntent,
  Buyer,
  CheckResult,
  Decision,
  IdentityProtocol,
  Mandate,
  Network,
  PaymentCredential,
  RejectCode,
  RejectDecision,
  RequestLocation,
  Stage,
} from './model.ts';

// Identity: RFC 9421 signatures (Web Bot Auth, Visa TAP, Mastercard Agent Pay)
export { DEFAULT_SIGNATURE_PROFILES } from './signatures/profiles.ts';
export type { SignatureProfile } from './signatures/profiles.ts';
export type { TrustedAgent } from './signatures/verify.ts';
export { parseSignatureAgent } from './signatures/signature-agent.ts';
export type { SignatureAgent } from './signatures/signature-agent.ts';
export { DIRECTORY_PATH } from './signatures/directory.ts';
export { jwkThumbprint } from './signatures/keys.ts';

// Mandates and checkout protocols (AP2, ACP, Stripe Shared Payment Tokens)
export { MandateVerificationError, readAp2Mandates } from './protocols/ap2.ts';
export type { MandateIssuer, ReadMandatesOptions } from './protocols/ap2.ts';
export { mandateFromAcpAllowance, mandateFromStripeSpt, readAcpRequest } from './protocols/acp.ts';
export { readBuyer } from './protocols/index.ts';
export type { AcpRequestInfo } from './protocols/acp.ts';

// Protocol reference: names, owners, links and support level
export { PROTOCOLS } from './protocols/catalog.ts';
export type { ProtocolInfo } from './protocols/catalog.ts';

// Openbuy account: guardrails from the dashboard, decisions reported to it
export type { AccountEvent, AccountOptions, ApprovalEvent, DecisionEvent } from './remote.ts';

// State
export { createMemoryStore } from './store.ts';
export type { IdempotencyRecord, MemoryStoreOptions, OpenbuyStore } from './store.ts';

// Receipts
export { buildDisputeEvidence, canonicalJson, confirmationFor, generateReceiptKey, orderReference, verifyReceipt } from './receipt.ts';
export type { DisputeEvidence, PurchaseConfirmation, Receipt, ReceiptDetails, SignedReceipt } from './receipt.ts';

// Debugging
export { explainDecision } from './debug.ts';
