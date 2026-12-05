import { algorithmFor, base64url, jwkThumbprint, verifyWithJwk } from '../signatures/keys.ts';

/**
 * SD-JWT (RFC 9901) and the delegation chains AP2 builds from it
 * (draft-gco-oauth-delegate-sd-jwt): `open~disclosures~~closed~disclosures~`.
 *
 * - The first token is signed by an issuer the verifier trusts.
 * - Every later token is a "KB-SD-JWT", signed with the key the token before
 *   it names in `cnf.jwk`, and bound to that token by a hash (`sd_hash` or
 *   `issuer_jwt_hash`). So only the holder of the delegated key can extend
 *   the chain, and no token can be swapped for another.
 *
 * The checks and their order follow AP2's reference implementation
 * (code/sdk/python/ap2/sdk/sdjwt), and are tested against tokens it produced.
 */

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type JsonObject = { [key: string]: Json };

/** A chain that is malformed, forged, tampered with, or out of date. */
export class MandateVerificationError extends Error {
  override name = 'MandateVerificationError';
}

const fail = (message: string): never => {
  throw new MandateVerificationError(message);
};

export const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const TYP_TERMINAL = ['kb+sd-jwt', 'kb-sd-jwt'];
const TYP_INTERMEDIATE = ['kb+sd-jwt+kb', 'kb-sd-jwt+kb'];
const HASHES: Record<string, string> = { 'sha-256': 'SHA-256', 'sha-384': 'SHA-384', 'sha-512': 'SHA-512' };
/** The reference's tolerance for clocks that disagree. */
const CLOCK_SKEW_SECONDS = 300;

export interface ParsedSdJwt {
  /** `header.payload.signature` */
  issuerJwt: string;
  disclosures: string[];
  /** A trailing Key Binding JWT (RFC 9901 §4.3), when the token has one. */
  kbJwt?: string;
  header: JsonObject;
  /** The signed payload, before disclosures are applied. */
  payload: JsonObject;
  /** `issuerJwt~disclosure~…~`: what `sd_hash` is computed over. */
  sdJwt: string;
}

function decodeSegment(segment: string, what: string): JsonObject {
  let decoded: Json;
  try {
    decoded = JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')) as Json;
  } catch {
    return fail(`Cannot read the JWT ${what}`);
  }
  return isObject(decoded) ? decoded : fail(`The JWT ${what} is not a JSON object`);
}

/** Parse one compact SD-JWT: `jwt~disclosure~…~` with an optional Key Binding JWT at the end. */
export function parseSdJwt(token: string): ParsedSdJwt {
  if (!token.includes('~')) fail('Not an SD-JWT: no "~" separator');
  const parts = token.split('~');
  const issuerJwt = parts[0] as string;
  const jwtSegments = issuerJwt.split('.');
  if (jwtSegments.length !== 3 || jwtSegments.some((s) => s === '')) fail('Not an SD-JWT: the first part must be header.payload.signature');
  const last = parts[parts.length - 1] as string;
  const disclosures = parts.slice(1, -1);
  if (disclosures.some((d) => d === '')) fail('Malformed SD-JWT: empty disclosure');
  if (last !== '' && last.split('.').length !== 3) fail('Malformed SD-JWT: it must end with "~" or a Key Binding JWT');
  return {
    issuerJwt,
    disclosures,
    ...(last === '' ? {} : { kbJwt: last }),
    header: decodeSegment(jwtSegments[0] as string, 'header'),
    payload: decodeSegment(jwtSegments[1] as string, 'payload'),
    sdJwt: `${[issuerJwt, ...disclosures].join('~')}~`,
  };
}

/**
 * Split a chain into its tokens. Tokens are joined by `~~`: the first `~`
 * is the end of one token, so it is put back on every token but the last.
 */
export function splitChain(chain: string): string[] {
  const segments = chain.split('~~');
  return segments.map((segment, index) => {
    if (index === segments.length - 1 || segment.endsWith('~')) return segment;
    const tail = segment.slice(segment.lastIndexOf('~') + 1);
    return tail.split('.').length === 3 && segment.includes('~') ? segment : `${segment}~`;
  });
}

async function hashAscii(text: string, sdAlg: Json | undefined): Promise<string> {
  const algorithm = sdAlg === undefined ? 'SHA-256' : typeof sdAlg === 'string' ? HASHES[sdAlg] : undefined;
  if (!algorithm) return fail(`Unsupported _sd_alg ${JSON.stringify(sdAlg)}`);
  return base64url(await crypto.subtle.digest(algorithm, Buffer.from(text, 'ascii')));
}

/** Check a compact JWS with a public key. The algorithm in its header must fit the key. */
async function verifyJws(jws: string, jwk: JsonWebKey, what: string): Promise<void> {
  const [header, payload, signature] = jws.split('.') as [string, string, string];
  const alg = decodeSegment(header, 'header').alg;
  if (typeof alg !== 'string' || alg.toLowerCase() === 'none') fail(`${what}: the JWT names no signature algorithm`);
  let algorithm;
  try {
    // An RSA key without its own `alg` verifies what the JWT's header names, like any JOSE library.
    algorithm = algorithmFor(jwk, alg as string, 'RS256');
  } catch (error) {
    return fail(`${what}: ${(error as Error).message}`);
  }
  const valid = await verifyWithJwk(jwk, algorithm, Buffer.from(`${header}.${payload}`, 'ascii'), Buffer.from(signature, 'base64url')).catch(
    () => false,
  );
  if (!valid) fail(`${what}: the signature does not verify`);
}

/** What a disclosure reveals: an object member (`[salt, name, value]`) or an array element (`[salt, value]`). */
type Disclosed = { name?: string; value: Json };

function readDisclosure(disclosure: string): Disclosed | undefined {
  let parsed: Json;
  try {
    parsed = JSON.parse(Buffer.from(disclosure, 'base64url').toString('utf8')) as Json;
  } catch {
    return undefined;
  }
  if (!Array.isArray(parsed)) return undefined;
  if (parsed.length === 3 && typeof parsed[1] === 'string') return { name: parsed[1], value: parsed[2] as Json };
  if (parsed.length === 2) return { value: parsed[1] as Json };
  return undefined;
}

/**
 * The claims of a token with its disclosures applied (RFC 9901 §7.1). A
 * disclosure counts only when the signed payload holds its digest, so nothing
 * can be added to a token after it was signed.
 */
async function expandClaims(token: ParsedSdJwt): Promise<JsonObject> {
  const sdAlg = token.payload._sd_alg;
  const byDigest = new Map<string, Disclosed>();
  for (const disclosure of token.disclosures) {
    const disclosed = readDisclosure(disclosure);
    if (disclosed) byDigest.set(await hashAscii(disclosure, sdAlg), disclosed);
  }

  const expand = (node: Json): Json => {
    if (Array.isArray(node)) {
      const out: Json[] = [];
      for (const item of node) {
        const digest = isObject(item) && Object.keys(item).length === 1 ? item['...'] : undefined;
        if (typeof digest === 'string') {
          const hit = byDigest.get(digest);
          if (hit) out.push(expand(hit.value)); // undisclosed elements are dropped
        } else {
          out.push(expand(item));
        }
      }
      return out;
    }
    if (!isObject(node)) return node;
    const out: JsonObject = {};
    for (const [key, value] of Object.entries(node)) {
      if (key === '_sd' && Array.isArray(value)) {
        for (const digest of value) {
          const hit = typeof digest === 'string' ? byDigest.get(digest) : undefined;
          if (hit?.name !== undefined) out[hit.name] = expand(hit.value);
        }
      } else if (key !== '_sd_alg') {
        out[key] = expand(value);
      }
    }
    return out;
  };

  const claims = expand(token.payload) as JsonObject;
  // AP2's delegate_payload lists the mandates a token carries. An entry is the
  // mandate itself, the digest of a disclosure that holds it, or (in a signed
  // payload) that disclosure written out.
  if (Array.isArray(claims.delegate_payload)) {
    claims.delegate_payload = claims.delegate_payload.map((item) => {
      if (typeof item !== 'string') return item;
      const value = (byDigest.get(item) ?? readDisclosure(item))?.value;
      return isObject(value) ? expand(value) : item;
    });
  }
  return claims;
}

/** The mandates a token carries: its `delegate_payload` objects, else the token's own claims. */
function mandatesOf(claims: JsonObject): JsonObject[] {
  const items = Array.isArray(claims.delegate_payload) ? claims.delegate_payload.filter(isObject) : [];
  return items.length > 0 ? items : [claims];
}

/** The key the next token in the chain must be signed with. */
function confirmationKey(claims: JsonObject): JsonWebKey | undefined {
  for (const candidate of [...mandatesOf(claims), claims]) {
    const cnf = candidate.cnf;
    if (isObject(cnf) && isObject(cnf.jwk)) return cnf.jwk as unknown as JsonWebKey;
  }
  return undefined;
}

function checkTimes(claims: JsonObject[], index: number, nowSeconds: number): void {
  for (const c of claims) {
    if (c.exp !== undefined) {
      if (typeof c.exp !== 'number') fail(`Token ${index}: exp is not a number`);
      if (nowSeconds > (c.exp as number) + CLOCK_SKEW_SECONDS) fail(`Token ${index} expired`);
    }
    if (c.iat !== undefined) {
      if (typeof c.iat !== 'number') fail(`Token ${index}: iat is not a number`);
      if ((c.iat as number) > nowSeconds + CLOCK_SKEW_SECONDS) fail(`Token ${index} was issued in the future`);
    }
  }
}

export interface VerifyChainOptions {
  /**
   * The key that signed the first token, from its header (`kid`), or
   * `undefined` when the store does not know the issuer. An unknown issuer is
   * not a failure: the chain is then left unverified.
   */
  issuerKey(header: JsonObject): Promise<JsonWebKey | undefined> | JsonWebKey | undefined;
  nowMs: number;
  /** Checked against the last token's `aud` and `nonce` when given. */
  expectedAudience?: string;
  expectedNonce?: string;
}

export type ChainResult =
  /** Every signature, hash and time check passed. `mandates` are the claims of each token, in order. */
  | { verified: true; mandates: JsonObject[] }
  /** The first token's issuer is not one the store trusts: nothing could be checked. */
  | { verified: false; reason: string; mandates: JsonObject[] };

/**
 * Verify a mandate chain (one token, or several joined by `~~`).
 *
 * @throws {MandateVerificationError} when the chain is malformed, a signature
 *   or binding hash does not check out, or a token is out of date.
 */
export async function verifyChain(chain: string, options: VerifyChainOptions): Promise<ChainResult> {
  const tokens = splitChain(chain).map(parseSdJwt);
  const nowSeconds = Math.floor(options.nowMs / 1000);
  const expanded = await Promise.all(tokens.map(expandClaims));
  const mandates = expanded.flatMap(mandatesOf);

  const root = tokens[0] as ParsedSdJwt;
  if (Array.isArray(root.header.x5c)) {
    // The reference also accepts an X.509 chain here. The SDK does not validate certificates.
    return { verified: false, reason: 'The first token is signed with a certificate (x5c), which the SDK does not check', mandates };
  }
  const rootKey = await options.issuerKey(root.header);
  if (!rootKey) return { verified: false, reason: 'The first token is signed by an issuer the store does not list', mandates };

  await verifyJws(root.issuerJwt, rootKey, 'Token 0');
  checkTimes([expanded[0] as JsonObject, ...mandatesOf(expanded[0] as JsonObject)], 0, nowSeconds);
  if (Array.isArray((expanded[0] as JsonObject).delegate_payload) && mandatesOf(expanded[0] as JsonObject).length > 1) {
    fail('Token 0 delegates more than one mandate');
  }

  for (let i = 1; i < tokens.length; i++) {
    const token = tokens[i] as ParsedSdJwt;
    const previous = tokens[i - 1] as ParsedSdJwt;
    const claims = expanded[i] as JsonObject;
    const isLast = i === tokens.length - 1;
    const typ = token.header.typ;
    const terminal = typeof typ === 'string' && TYP_TERMINAL.includes(typ);
    if (!terminal && !(typeof typ === 'string' && TYP_INTERMEDIATE.includes(typ))) {
      fail(`Token ${i}: typ ${JSON.stringify(typ)} is not a key-binding SD-JWT`);
    }

    const key = confirmationKey(expanded[i - 1] as JsonObject);
    if (!key) fail(`Token ${i - 1} names no key (cnf.jwk) for the next token`);
    await verifyJws(token.issuerJwt, key as JsonWebKey, `Token ${i}`);

    // Bound to the token before it by exactly one hash.
    const hasSdHash = token.payload.sd_hash !== undefined;
    const hasIssuerHash = token.payload.issuer_jwt_hash !== undefined;
    if (hasSdHash === hasIssuerHash) fail(`Token ${i} must carry exactly one of sd_hash and issuer_jwt_hash`);
    const expected = await hashAscii(hasSdHash ? previous.sdJwt : previous.issuerJwt, previous.payload._sd_alg);
    if ((hasSdHash ? token.payload.sd_hash : token.payload.issuer_jwt_hash) !== expected) {
      fail(`Token ${i} is not bound to the token before it (${hasSdHash ? 'sd_hash' : 'issuer_jwt_hash'} mismatch)`);
    }

    if (typeof token.payload.iat !== 'number') fail(`Token ${i} has no iat`);
    const hasNextKey = Array.isArray(claims.delegate_payload) && claims.delegate_payload.some((item) => isObject(item) && isObject(item.cnf));
    if (terminal && hasNextKey) fail(`Token ${i} ends the chain, so it must not delegate a key (cnf)`);
    if (!terminal && !hasNextKey) fail(`Token ${i} continues the chain, so it must delegate a key (cnf)`);
    if (!isLast && Array.isArray(claims.delegate_payload) && mandatesOf(claims).length > 1) fail(`Token ${i} delegates more than one mandate`);
    if (terminal) {
      if (options.expectedAudience !== undefined && claims.aud !== options.expectedAudience) fail(`Token ${i} is for another audience`);
      if (options.expectedNonce !== undefined && claims.nonce !== options.expectedNonce) fail(`Token ${i} has the wrong nonce`);
    }
    checkTimes([claims, ...mandatesOf(claims)], i, nowSeconds);
  }

  // A standard Key Binding JWT at the very end (RFC 9901 §4.3): signed by the last token's key, over that token.
  const last = tokens[tokens.length - 1] as ParsedSdJwt;
  if (last.kbJwt) {
    const key = confirmationKey(expanded[expanded.length - 1] as JsonObject);
    if (!key) fail('The Key Binding JWT has no key (cnf.jwk) to be checked with');
    await verifyJws(last.kbJwt, key as JsonWebKey, 'Key Binding JWT');
    const kb = decodeSegment(last.kbJwt.split('.')[1] as string, 'payload');
    if (kb.sd_hash !== (await hashAscii(last.sdJwt, last.payload._sd_alg))) fail('The Key Binding JWT is not bound to its token (sd_hash mismatch)');
    if (options.expectedAudience !== undefined && kb.aud !== options.expectedAudience) fail('The Key Binding JWT is for another audience');
    if (options.expectedNonce !== undefined && kb.nonce !== options.expectedNonce) fail('The Key Binding JWT has the wrong nonce');
  }

  return { verified: true, mandates };
}

/** Read a chain's mandates without checking anything. For stores that list no issuers. */
export async function readChain(chain: string): Promise<JsonObject[]> {
  return (await Promise.all(splitChain(chain).map(parseSdJwt).map(expandClaims))).flatMap(mandatesOf);
}

/** Find a JWK by the `kid` a JWT header names: the key's own `kid`, or its RFC 7638 thumbprint. */
export async function keyByKid(keys: readonly JsonWebKey[], kid: Json | undefined): Promise<JsonWebKey | undefined> {
  if (typeof kid !== 'string') return undefined;
  for (const jwk of keys) {
    if ((jwk as { kid?: unknown }).kid === kid) return jwk;
    if ((await jwkThumbprint(jwk).catch(() => undefined)) === kid) return jwk;
  }
  return undefined;
}
