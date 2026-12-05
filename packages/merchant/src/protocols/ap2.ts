import type { Mandate } from '../model.ts';
import { isObject, keyByKid, MandateVerificationError, readChain, verifyChain, type Json, type JsonObject } from './sdjwt.ts';

/**
 * AP2 (Agent Payments Protocol) v0.2 mandates.
 *
 * AP2 has two mandate types, each open or closed, carried as SD-JWTs:
 * - `mandate.checkout.open.1` / `mandate.checkout.1`
 * - `mandate.payment.open.1`  / `mandate.payment.1`
 *
 * An open mandate holds the person's constraints, given once, for an agent
 * acting alone. A closed mandate authorizes one specific checkout or payment,
 * and is chained to the open one: `open~…~~closed~…~`.
 *
 * With `issuers`, the chain is verified (see sdjwt.ts): the first token's
 * signature against a listed issuer, every later token against the key the
 * token before it delegated, and the hashes that bind them. Mandates from a
 * verified chain have `verified: true`. Without `issuers`, or from an issuer
 * that is not listed, mandates are read as they are and have
 * `verified: false`: still safe for limits, because a mandate can only make
 * them stricter, but not proof that the person approved anything.
 */
const MANDATE_TYPES = new Set([
  'mandate.checkout.open.1',
  'mandate.checkout.1',
  'mandate.payment.open.1',
  'mandate.payment.1',
]);

/** Someone whose signature on a mandate the store accepts: a wallet, a credential provider, an agent provider. */
export interface MandateIssuer {
  name: string;
  /** Public keys (JWK). The mandate's header names one by `kid`: the key's own `kid`, or its RFC 7638 thumbprint. */
  keys: readonly JsonWebKey[];
}

export interface ReadMandatesOptions {
  /** Issuers whose mandates are verified. Without any, mandates are only read. */
  issuers?: readonly MandateIssuer[];
  /** Current time in milliseconds. Default now. */
  nowMs?: number;
}

/** AP2 amounts are integers in minor units; tolerate decimal major units, as some examples show. */
const toMinorUnits = (value: Json | undefined): number | undefined =>
  typeof value !== 'number' || !Number.isFinite(value)
    ? undefined
    : Number.isInteger(value)
      ? value
      : Math.round(value * 100);

function findMandates(node: Json, found: JsonObject[] = []): JsonObject[] {
  if (Array.isArray(node)) {
    for (const item of node) findMandates(item, found);
  } else if (isObject(node)) {
    if (typeof node.vct === 'string' && MANDATE_TYPES.has(node.vct)) found.push(node);
    for (const value of Object.values(node)) findMandates(value, found);
  }
  return found;
}

/** Names a merchant can be matched by (AP2 Merchant object). */
function merchantNames(merchant: Json | undefined): string[] {
  if (!isObject(merchant)) return [];
  return ['name', 'legal_name', 'brand_name', 'domain_name', 'id']
    .map((key) => merchant[key])
    .filter((value): value is string => typeof value === 'string');
}

function toMandate(claims: JsonObject, issuer: string | undefined): Mandate {
  const mandate: Mandate = { source: 'ap2', kind: claims.vct as string, verified: issuer !== undefined };
  if (issuer !== undefined) mandate.issuer = issuer;
  if (typeof claims.exp === 'number') mandate.expiresAt = new Date(claims.exp * 1000).toISOString();

  // Closed payment mandate: the exact amount the person (or agent) authorized.
  if (isObject(claims.payment_amount)) {
    const amount = toMinorUnits(claims.payment_amount.amount);
    if (amount !== undefined) mandate.perPurchaseMax = amount;
    if (typeof claims.payment_amount.currency === 'string') mandate.currency = claims.payment_amount.currency;
  }
  if (claims.payee !== undefined) mandate.merchants = merchantNames(claims.payee);
  if (typeof claims.transaction_id === 'string') mandate.id = claims.transaction_id;

  // Open mandates: the person's constraints.
  for (const constraint of Array.isArray(claims.constraints) ? claims.constraints : []) {
    if (!isObject(constraint)) continue;
    const max = toMinorUnits(constraint.max);
    const currency = typeof constraint.currency === 'string' ? constraint.currency : undefined;
    if (constraint.type === 'payment.amount_range' && max !== undefined) {
      mandate.perPurchaseMax = max;
      if (currency) mandate.currency = currency;
    } else if (constraint.type === 'payment.budget' && max !== undefined) {
      mandate.totalMax = max;
      if (currency) mandate.currency = currency;
    } else if (constraint.type === 'checkout.allowed_merchants' || constraint.type === 'payment.allowed_payees') {
      // Per the spec, a list with no disclosed entries makes the constraint fail: [] matches no merchant.
      mandate.merchants = (Array.isArray(constraint.allowed) ? constraint.allowed : []).flatMap(merchantNames);
    }
  }
  return mandate;
}

/**
 * Read the AP2 mandates in an SD-JWT or a `~~`-joined chain, verifying the
 * chain when its issuer is one of `options.issuers`.
 *
 * @throws {MandateVerificationError} when the token is not a readable SD-JWT,
 *   or a listed issuer's chain does not verify (forged, tampered with, expired).
 */
export async function readAp2Mandates(token: string, options: ReadMandatesOptions = {}): Promise<Mandate[]> {
  const issuers = options.issuers ?? [];
  if (issuers.length === 0) return (await readChain(token)).flatMap((claims) => findMandates(claims)).map((m) => toMandate(m, undefined));

  let issuer: string | undefined;
  const result = await verifyChain(token, {
    nowMs: options.nowMs ?? Date.now(),
    async issuerKey(header) {
      for (const candidate of issuers) {
        const key = await keyByKid(candidate.keys, header.kid);
        if (key) {
          issuer = candidate.name;
          return key;
        }
      }
      return undefined;
    },
  });
  return result.mandates.flatMap((claims) => findMandates(claims)).map((m) => toMandate(m, result.verified ? issuer : undefined));
}

export { MandateVerificationError };
