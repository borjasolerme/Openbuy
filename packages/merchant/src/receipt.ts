import type { Approval } from './approvals.ts';
import type { AgentIdentity, Decision, Mandate } from './model.ts';
import type { AgentLimits } from './policy.ts';
import { base64url, jwkThumbprint } from './signatures/keys.ts';

/** What the merchant adds to a decision once the payment went through. */
export interface ReceiptDetails {
  /** Price actually charged, in minor units. It can never be above the price that was evaluated. */
  priceCharged: number;
  /** Payment reference at the bank or PSP. */
  paymentRef: string;
  paymentProvider: string;
  /** The person's approval. Required when the decision was `needs_approval`. */
  approval?: Approval;
  /** Proof of strong customer authentication (3-D Secure, bank challenge id). */
  scaProof?: string;
}

/** The receipt: who bought, under which rules and mandates, who approved, and what was charged. */
export interface Receipt {
  id: string;
  issuedAt: string;
  merchant: string;
  attemptId: string;
  /** What was bought, as the merchant described it to `evaluate`. */
  description?: string;
  agent: AgentIdentity;
  /** `policy.version` of the rules that decided. */
  policyVersion: string;
  /** The limits that applied. */
  limits: AgentLimits;
  mandates: Mandate[];
  /** Who gave the OK: a rule (auto-approved) or the person. */
  approval: { by: 'auto' } | { by: 'person'; approvalId: string; method?: string; at: string };
  currency: string;
  /** Price the checks evaluated (what the agent was shown), in minor units. */
  priceShown: number;
  priceCharged: number;
  paymentRef: string;
  paymentProvider: string;
  /** Salted hash of the client IP. */
  ipHash?: string;
  scaProof?: string;
}

export interface SignedReceipt {
  receipt: Receipt;
  /** base64url Ed25519 signature over `canonicalJson(receipt)`. */
  signature: string;
  /** JWK thumbprint of the signing key. */
  kid: string;
  alg: 'EdDSA';
}

/** Everything a dispute needs, as one JSON document. */
export interface DisputeEvidence {
  receipt: SignedReceipt;
  /** Public key that verifies `receipt.signature`. */
  publicKey: JsonWebKey;
  /** How to check the signature. */
  verification: string;
  /** One paragraph for a human reviewer. */
  summary: string;
}

/** Deterministic JSON: object keys sorted, no whitespace. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/** The public half of an Ed25519 JWK. */
export const publicJwkOf = ({ kty, crv, x }: JsonWebKey): JsonWebKey => ({ kty, crv, x }) as JsonWebKey;

/** Generate an Ed25519 key pair for signing receipts. Keep `privateJwk` secret. */
export async function generateReceiptKey(): Promise<{ privateJwk: JsonWebKey; publicJwk: JsonWebKey }> {
  const pair = (await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify'])) as CryptoKeyPair;
  const { kty, crv, x, d } = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const privateJwk = { kty, crv, x, d } as JsonWebKey;
  return { privateJwk, publicJwk: publicJwkOf(privateJwk) };
}

/**
 * Build and sign the receipt for a completed payment.
 *
 * @throws {TypeError} for a rejected decision, or a `needs_approval` decision without its approved approval.
 * @throws {RangeError} when `priceCharged` is above the price that was evaluated.
 */
export async function issueReceipt(
  merchant: string,
  decision: Decision,
  details: ReceiptDetails,
  privateJwk: JsonWebKey,
  now: () => number = Date.now,
): Promise<SignedReceipt> {
  if (decision.outcome === 'reject') throw new TypeError('issueReceipt: a rejected attempt has no receipt');
  const priceShown = decision.intent.amount;
  if (priceShown === undefined) throw new TypeError('issueReceipt: the decision has no amount');
  if (!Number.isSafeInteger(details.priceCharged) || details.priceCharged < 0 || details.priceCharged > priceShown) {
    throw new RangeError('issueReceipt: priceCharged must be between 0 and the price that was evaluated');
  }

  let approval: Receipt['approval'] = { by: 'auto' };
  if (decision.outcome === 'needs_approval') {
    const given = details.approval;
    if (!given || given.status !== 'approved' || given.attemptId !== decision.attemptId) {
      throw new TypeError('issueReceipt: this decision needs the approved approval for the same attempt');
    }
    approval = {
      by: 'person',
      approvalId: given.id,
      at: given.resolvedAt ?? given.createdAt,
      ...(given.method === undefined ? {} : { method: given.method }),
    };
  }

  const { kty, crv, x, d } = privateJwk;
  const key = await crypto.subtle.importKey('jwk', { kty, crv, x, d } as JsonWebKey, 'Ed25519', false, ['sign']);
  const receipt: Receipt = {
    id: `rcpt_${crypto.randomUUID()}`,
    issuedAt: new Date(now()).toISOString(),
    merchant,
    attemptId: decision.attemptId,
    ...(decision.intent.description ? { description: decision.intent.description } : {}),
    agent: decision.agent,
    policyVersion: decision.policyVersion,
    limits: decision.limits,
    mandates: decision.mandates,
    approval,
    currency: decision.intent.currency,
    priceShown,
    priceCharged: details.priceCharged,
    paymentRef: details.paymentRef,
    paymentProvider: details.paymentProvider,
    ...(decision.ipHash === undefined ? {} : { ipHash: decision.ipHash }),
    ...(details.scaProof === undefined ? {} : { scaProof: details.scaProof }),
  };
  const signature = await crypto.subtle.sign('Ed25519', key, new TextEncoder().encode(canonicalJson(receipt)));
  return { receipt, signature: base64url(signature), kid: await jwkThumbprint(publicJwkOf(privateJwk)), alg: 'EdDSA' };
}

/** Check a receipt's signature against the merchant's public receipt key. */
export async function verifyReceipt(signed: SignedReceipt, publicJwk: JsonWebKey): Promise<boolean> {
  const key = await crypto.subtle.importKey('jwk', publicJwkOf(publicJwk), 'Ed25519', false, ['verify']);
  return crypto.subtle.verify(
    'Ed25519',
    key,
    Buffer.from(signed.signature, 'base64url'),
    new TextEncoder().encode(canonicalJson(signed.receipt)),
  );
}

/** Bundle a receipt with what a reviewer needs to check it, for a dispute. */
export function buildDisputeEvidence(signed: SignedReceipt, publicJwk: JsonWebKey): DisputeEvidence {
  const { receipt } = signed;
  const who =
    receipt.agent.status === 'verified'
      ? `the agent ${receipt.agent.name} (verified with ${receipt.agent.protocol}, key ${receipt.agent.keyId})`
      : 'an unsigned agent';
  const approved =
    receipt.approval.by === 'person'
      ? `The person approved it on ${receipt.approval.at}${receipt.approval.method ? ` by ${receipt.approval.method}` : ''}.`
      : `It was within the limits the seller auto-approves (policy ${receipt.policyVersion}).`;
  const price = (amount: number) => `${(amount / 100).toFixed(2)} ${receipt.currency}`;
  return {
    receipt: signed,
    publicKey: publicJwkOf(publicJwk),
    verification:
      'Ed25519 signature (base64url) over the canonical JSON of `receipt.receipt`: object keys sorted, no whitespace.',
    summary:
      `On ${receipt.issuedAt}, ${who} bought from ${receipt.merchant}. ` +
      `Price shown ${price(receipt.priceShown)}, charged ${price(receipt.priceCharged)} ` +
      `(${receipt.paymentProvider} ${receipt.paymentRef}). ${approved}`,
  };
}

/**
 * The order reference a person can read out or type: "OB-2C28-F79E", from the
 * receipt's id. Short enough to quote to the seller; the full ids stay on the receipt.
 */
export function orderReference(receipt: Pick<Receipt, 'id'>): string {
  const hex = receipt.id.replace(/^rcpt_/, '').replace(/[^0-9a-f]/gi, '').toUpperCase();
  return `OB-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

/**
 * What the seller tells the agent after a payment, so the agent can tell the
 * person what they bought and what they can do with it. A raw payment id
 * means nothing to a person: this gives them an order reference, the amount,
 * how it was paid and where the receipt is.
 */
export interface PurchaseConfirmation {
  /** Short order reference to quote to the seller (returns, delivery, questions). */
  reference: string;
  /** One or two plain sentences the agent can show the person as they are. */
  message: string;
  /** Who sold it: the merchant name on the receipt. */
  seller: string;
  item?: string;
  /** Written out, e.g. "35.00 EUR". */
  amount: string;
  paid_at: string;
  /** How it was paid, in words the person knows: "bank transfer", "card". */
  paid_with?: string;
  /** Who said yes: the person, or the seller's rules without asking. */
  approved_by: 'person' | 'seller rules';
  /** A page where the person can see and download the receipt. */
  receipt_url?: string;
  /** The payment provider's own receipt, when it has one (e.g. Stripe's). */
  provider_receipt_url?: string;
  /** The bank's or card processor's id for the payment: what to quote to them in a dispute. */
  payment_reference: string;
  /** What the reference and the receipt are for, in one sentence, for the person. */
  keep: string;
}

/**
 * The confirmation for a paid checkout: put it in your response to the agent.
 *
 * @example
 * const receipt = await openbuy.issueReceipt(decision, { priceCharged, paymentRef, paymentProvider: 'stripe' });
 * return Response.json({
 *   status: 'approved',
 *   confirmation: confirmationFor(receipt, { paidWith: 'card', receiptUrl: `https://store.example/receipts/${receipt.receipt.id}` }),
 * });
 */
export function confirmationFor(
  signed: SignedReceipt,
  options: { paidWith?: string; receiptUrl?: string; providerReceiptUrl?: string } = {},
): PurchaseConfirmation {
  const { receipt } = signed;
  const reference = orderReference(receipt);
  const amount = `${(receipt.priceCharged / 100).toFixed(2)} ${receipt.currency}`;
  const what = receipt.description ? `${receipt.description} for ${amount}` : amount;
  return {
    reference,
    message:
      `Paid: ${what} at ${receipt.merchant}${options.paidWith ? `, by ${options.paidWith}` : ''}. ` +
      `The order reference is ${reference}.`,
    seller: receipt.merchant,
    ...(receipt.description ? { item: receipt.description } : {}),
    amount,
    paid_at: receipt.issuedAt,
    ...(options.paidWith ? { paid_with: options.paidWith } : {}),
    approved_by: receipt.approval.by === 'person' ? 'person' : 'seller rules',
    ...(options.receiptUrl ? { receipt_url: options.receiptUrl } : {}),
    ...(options.providerReceiptUrl ? { provider_receipt_url: options.providerReceiptUrl } : {}),
    payment_reference: receipt.paymentRef,
    keep:
      `Quote ${reference} to ${receipt.merchant} for delivery, a return or a refund. ` +
      'The receipt is signed by the seller and is the proof of purchase' +
      `${options.receiptUrl ? '' : ' (ask the seller for it)'}.`,
  };
}
