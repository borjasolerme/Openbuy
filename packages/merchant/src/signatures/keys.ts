/**
 * Public keys (JWK) and the signature algorithms the SDK verifies.
 *
 * | Key                | HTTP signatures (RFC 9421) | JWTs (JOSE) |
 * | ------------------ | -------------------------- | ----------- |
 * | OKP, Ed25519       | ed25519                    | EdDSA       |
 * | EC, P-256          | ecdsa-p256-sha256          | ES256       |
 * | EC, P-384          | ecdsa-p384-sha384          | ES384       |
 * | RSA, 2048+ bits    | rsa-pss-sha512, rsa-v1_5-sha256 | PS256, PS512, RS256 |
 *
 * The algorithm always follows from the key: a signature may name it, but can
 * never pick one the key is not for.
 */

const encoder = new TextEncoder();

export function base64url(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return Buffer.from(view).toString('base64url');
}

/** One way of signing: its two names, and how WebCrypto imports the key and verifies. */
export interface SignatureAlgorithm {
  /** Name in RFC 9421's registry, e.g. "ecdsa-p256-sha256". Absent for JOSE-only algorithms. */
  rfc9421?: string;
  /** Name in JOSE, e.g. "ES256". */
  jose: string;
  importParams: AlgorithmIdentifier | RsaHashedImportParams | EcKeyImportParams;
  verifyParams: AlgorithmIdentifier | RsaPssParams | EcdsaParams;
}

const ED25519: SignatureAlgorithm = { rfc9421: 'ed25519', jose: 'EdDSA', importParams: 'Ed25519', verifyParams: 'Ed25519' };
const ES256: SignatureAlgorithm = {
  rfc9421: 'ecdsa-p256-sha256',
  jose: 'ES256',
  importParams: { name: 'ECDSA', namedCurve: 'P-256' },
  verifyParams: { name: 'ECDSA', hash: 'SHA-256' },
};
const ES384: SignatureAlgorithm = {
  rfc9421: 'ecdsa-p384-sha384',
  jose: 'ES384',
  importParams: { name: 'ECDSA', namedCurve: 'P-384' },
  verifyParams: { name: 'ECDSA', hash: 'SHA-384' },
};
// RFC 9421 §3.3.1 and RFC 7518 §3.5: the salt is as long as the hash.
const PS512: SignatureAlgorithm = {
  rfc9421: 'rsa-pss-sha512',
  jose: 'PS512',
  importParams: { name: 'RSA-PSS', hash: 'SHA-512' },
  verifyParams: { name: 'RSA-PSS', saltLength: 64 },
};
const PS256: SignatureAlgorithm = {
  jose: 'PS256',
  importParams: { name: 'RSA-PSS', hash: 'SHA-256' },
  verifyParams: { name: 'RSA-PSS', saltLength: 32 },
};
const RS256: SignatureAlgorithm = {
  rfc9421: 'rsa-v1_5-sha256',
  jose: 'RS256',
  importParams: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
  verifyParams: 'RSASSA-PKCS1-v1_5',
};

const RSA_ALGORITHMS = [PS512, PS256, RS256];

/** Every algorithm name the SDK accepts in an HTTP signature's `alg`, as written in the wild. */
export const HTTP_SIGNATURE_ALGORITHMS: readonly string[] = [
  'ed25519',
  'Ed25519',
  'ED25519',
  'ecdsa-p256-sha256',
  'ecdsa-p384-sha384',
  'rsa-pss-sha512',
  'rsa-v1_5-sha256',
];

const sameName = (a: string | undefined, b: string) => a !== undefined && a.toLowerCase() === b.toLowerCase();
const named = (algorithm: SignatureAlgorithm, name: string) => sameName(algorithm.rfc9421, name) || sameName(algorithm.jose, name);

/** An RSA modulus under 2048 bits is not acceptable (base64url: 342 characters). */
const RSA_MIN_MODULUS_CHARS = 342;

/**
 * The algorithm a key signs with. `claimed` is the name the signature gave
 * (RFC 9421 `alg`, or a JWT header's `alg`), if any: it must fit the key.
 *
 * An RSA key works with several algorithms, so there the claimed name, else
 * the key's own `alg`, decides; with neither, `rsaDefault`.
 *
 * @throws {TypeError} for a key type the SDK does not support, or a claimed algorithm that does not fit the key.
 */
export function algorithmFor(jwk: JsonWebKey, claimed?: string, rsaDefault: 'PS512' | 'RS256' = 'PS512'): SignatureAlgorithm {
  let algorithm: SignatureAlgorithm | undefined;
  if (jwk.kty === 'OKP' && jwk.crv === 'Ed25519') algorithm = ED25519;
  else if (jwk.kty === 'EC' && jwk.crv === 'P-256') algorithm = ES256;
  else if (jwk.kty === 'EC' && jwk.crv === 'P-384') algorithm = ES384;
  else if (jwk.kty === 'RSA') {
    if (typeof jwk.n !== 'string' || jwk.n.length < RSA_MIN_MODULUS_CHARS) throw new TypeError('RSA keys must be at least 2048 bits');
    const wanted = claimed ?? jwk.alg ?? rsaDefault;
    algorithm = RSA_ALGORITHMS.find((candidate) => named(candidate, wanted));
    if (!algorithm) throw new TypeError(`Algorithm ${wanted} is not supported for RSA keys`);
    return algorithm;
  }
  if (!algorithm) {
    throw new TypeError(`Unsupported key: kty ${JSON.stringify(jwk.kty)}${jwk.crv ? `, crv ${JSON.stringify(jwk.crv)}` : ''}`);
  }
  if (claimed !== undefined && !named(algorithm, claimed)) {
    throw new TypeError(`Algorithm ${claimed} does not fit a ${jwk.kty} ${jwk.crv} key`);
  }
  return algorithm;
}

/**
 * Keep only the members that define the public key.
 *
 * Runtimes disagree on `alg` for some JWKs (Ed25519 is "EdDSA" or "Ed25519",
 * depending on the Node.js version), and `importKey` rejects a JWK whose
 * `alg`, `use` or `key_ops` it doesn't expect. Dropping them makes import work
 * everywhere, and guarantees a private key is never kept by mistake.
 */
export function normalizePublicJwk(jwk: JsonWebKey): JsonWebKey {
  if (jwk.kty === 'OKP' && jwk.crv === 'Ed25519' && typeof jwk.x === 'string') return { kty: 'OKP', crv: 'Ed25519', x: jwk.x };
  if (jwk.kty === 'EC' && (jwk.crv === 'P-256' || jwk.crv === 'P-384') && typeof jwk.x === 'string' && typeof jwk.y === 'string') {
    return { kty: 'EC', crv: jwk.crv, x: jwk.x, y: jwk.y };
  }
  if (jwk.kty === 'RSA' && typeof jwk.n === 'string' && typeof jwk.e === 'string') return { kty: 'RSA', n: jwk.n, e: jwk.e };
  throw new TypeError('Supported public keys: Ed25519 (OKP), P-256 and P-384 (EC), and RSA');
}

/** RFC 7638 JWK thumbprint (SHA-256, base64url). Web Bot Auth uses it as the `keyid`. */
export async function jwkThumbprint(jwk: JsonWebKey): Promise<string> {
  // RFC 7638: required members only, in lexicographic order, no whitespace.
  // `normalizePublicJwk` returns exactly those members; sort them by name.
  const members = Object.entries(normalizePublicJwk(jwk)).sort(([a], [b]) => (a < b ? -1 : 1));
  return base64url(await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(Object.fromEntries(members)))));
}

/** Check `signature` over `data` with a public key. Never throws for a bad signature: it answers false. */
export async function verifyWithJwk(
  jwk: JsonWebKey,
  algorithm: SignatureAlgorithm,
  data: Uint8Array,
  signature: Uint8Array,
): Promise<boolean> {
  const key = await crypto.subtle.importKey('jwk', normalizePublicJwk(jwk), algorithm.importParams, false, ['verify']);
  return crypto.subtle.verify(algorithm.verifyParams, key, signature as BufferSource, data as BufferSource);
}
