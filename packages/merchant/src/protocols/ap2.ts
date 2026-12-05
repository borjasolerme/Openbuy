import type { Mandate } from '../model.ts';

/**
 * AP2 (Agent Payments Protocol) v0.2 mandates.
 *
 * AP2 has two mandate types, each open or closed, carried as SD-JWTs:
 * - `mandate.checkout.open.1` / `mandate.checkout.1`
 * - `mandate.payment.open.1`  / `mandate.payment.1`
 *
 * An open mandate holds the person's constraints, given once, for an agent
 * acting alone. A closed mandate authorizes one specific checkout or payment.
 *
 * NOT VERIFIED YET: this reads what a mandate says but does not check its
 * signatures (issuer, key binding, `sd_hash` chain). Every mandate it returns
 * has `verified: false`. That is safe for limits, because a mandate can only
 * make them stricter, but it is not proof that the person approved anything.
 */
const MANDATE_TYPES = new Set([
  'mandate.checkout.open.1',
  'mandate.checkout.1',
  'mandate.payment.open.1',
  'mandate.payment.1',
]);

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const decodeJson = (segment: string): Json => JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')) as Json;

const isObject = (value: Json | undefined): value is { [key: string]: Json } =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** AP2 amounts are integers in minor units; tolerate decimal major units, as some examples show. */
const toMinorUnits = (value: Json | undefined): number | undefined =>
  typeof value !== 'number' || !Number.isFinite(value)
    ? undefined
    : Number.isInteger(value)
      ? value
      : Math.round(value * 100);

/** Expand an SD-JWT into its full claims, using the disclosures that were sent. */
async function expandSdJwt(sdJwt: string): Promise<Json> {
  const [issuerJwt, ...rest] = sdJwt.split('~');
  const payloadSegment = issuerJwt?.split('.')[1];
  if (!payloadSegment) throw new SyntaxError('Not an SD-JWT');

  // digest → disclosed property ([salt, name, value]) or array element ([salt, value])
  const disclosed = new Map<string, { name?: string; value: Json }>();
  for (const disclosure of rest) {
    if (!disclosure || disclosure.includes('.')) continue; // empty tail or key-binding JWT
    const parsed = decodeJson(disclosure);
    if (!Array.isArray(parsed)) continue;
    const digest = Buffer.from(await crypto.subtle.digest('SHA-256', Buffer.from(disclosure, 'ascii'))).toString(
      'base64url',
    );
    if (parsed.length === 3 && typeof parsed[1] === 'string') {
      disclosed.set(digest, { name: parsed[1], value: parsed[2] as Json });
    } else if (parsed.length === 2) {
      disclosed.set(digest, { value: parsed[1] as Json });
    }
  }

  const expand = (node: Json): Json => {
    if (Array.isArray(node)) {
      const out: Json[] = [];
      for (const item of node) {
        const digest = isObject(item) && Object.keys(item).length === 1 ? item['...'] : undefined;
        if (typeof digest === 'string') {
          const hit = disclosed.get(digest);
          if (hit) out.push(expand(hit.value)); // undisclosed elements are dropped
        } else {
          out.push(expand(item));
        }
      }
      return out;
    }
    if (!isObject(node)) return node;
    const out: { [key: string]: Json } = {};
    for (const [key, value] of Object.entries(node)) {
      if (key === '_sd' && Array.isArray(value)) {
        for (const digest of value) {
          const hit = typeof digest === 'string' ? disclosed.get(digest) : undefined;
          if (hit?.name !== undefined) out[hit.name] = expand(hit.value);
        }
      } else if (key !== '_sd_alg') {
        out[key] = expand(value);
      }
    }
    return out;
  };

  return expand(decodeJson(payloadSegment));
}

function findMandates(node: Json, found: { [key: string]: Json }[] = []): { [key: string]: Json }[] {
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

function toMandate(claims: { [key: string]: Json }): Mandate {
  const mandate: Mandate = { source: 'ap2', kind: claims.vct as string, verified: false };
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
 * Read the AP2 mandates inside an SD-JWT, without verifying signatures.
 * Throws `SyntaxError` if the token is not a readable SD-JWT.
 */
export async function readAp2Mandates(sdJwt: string): Promise<Mandate[]> {
  return findMandates(await expandSdJwt(sdJwt)).map(toMandate);
}
