/** JWK helpers for the Ed25519 keys agents sign with. */

const encoder = new TextEncoder();

export function base64url(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return Buffer.from(view).toString('base64url');
}

/**
 * Keep only the members that define an Ed25519 public key.
 *
 * Runtimes disagree on `alg` for Ed25519 JWKs ("EdDSA" vs "Ed25519", depending
 * on the Node.js version), and `importKey` rejects a JWK whose `alg`, `use` or
 * `key_ops` it doesn't expect. Dropping them makes import work everywhere.
 */
export function normalizePublicJwk(jwk: JsonWebKey): JsonWebKey {
  if (jwk.kty !== 'OKP' || jwk.crv !== 'Ed25519' || typeof jwk.x !== 'string') {
    throw new TypeError('Only Ed25519 public keys (kty "OKP", crv "Ed25519") are supported');
  }
  return { kty: 'OKP', crv: 'Ed25519', x: jwk.x };
}

/** RFC 7638 JWK thumbprint (SHA-256, base64url). Web Bot Auth uses it as the `keyid`. */
export async function jwkThumbprint(jwk: JsonWebKey): Promise<string> {
  const { crv, kty, x } = normalizePublicJwk(jwk);
  // RFC 7638: required members only, in lexicographic order, no whitespace.
  const canonical = JSON.stringify({ crv, kty, x });
  return base64url(await crypto.subtle.digest('SHA-256', encoder.encode(canonical)));
}

export function importVerifyKey(jwk: JsonWebKey): Promise<CryptoKey> {
  return crypto.subtle.importKey('jwk', normalizePublicJwk(jwk), 'Ed25519', true, ['verify']);
}
