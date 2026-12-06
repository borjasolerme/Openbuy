/**
 * Test helpers: an agent that signs requests the way real agents do, without
 * any network. Import from `@openbuy/merchant/testing`.
 *
 * @example
 * const agent = await createTestAgent({ origin: 'https://agent.test' });
 * const openbuy = createOpenbuy({
 *   merchant: 'Your business',
 *   trustedAgents: [agent.trusted()],
 *   fetch: directoryFetch(agent),
 * });
 * const decision = await openbuy.evaluate(await agent.sign(request), { amount: 20_000 });
 */
import { appendSignature, component, createSignature } from 'http-message-sig';
import { DIRECTORY_PATH } from './signatures/directory.ts';
import { jwkThumbprint, normalizePublicJwk } from './signatures/keys.ts';
import type { TrustedAgent } from './signatures/verify.ts';

/** The kinds of key a test agent can sign with: every kind the SDK verifies. */
export type TestKeyType = 'ed25519' | 'es256' | 'es384' | 'rsa-pss-sha512' | 'rsa-v1_5-sha256';

const RSA = { modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };
const KEY_TYPES: Record<
  TestKeyType,
  {
    generate: AlgorithmIdentifier | EcKeyGenParams | RsaHashedKeyGenParams;
    sign: AlgorithmIdentifier | EcdsaParams | RsaPssParams;
    /** The JOSE name, published as the key's `alg`. */
    jose: string;
  }
> = {
  ed25519: { generate: 'Ed25519', sign: 'Ed25519', jose: 'EdDSA' },
  es256: { generate: { name: 'ECDSA', namedCurve: 'P-256' }, sign: { name: 'ECDSA', hash: 'SHA-256' }, jose: 'ES256' },
  es384: { generate: { name: 'ECDSA', namedCurve: 'P-384' }, sign: { name: 'ECDSA', hash: 'SHA-384' }, jose: 'ES384' },
  'rsa-pss-sha512': { generate: { name: 'RSA-PSS', hash: 'SHA-512', ...RSA }, sign: { name: 'RSA-PSS', saltLength: 64 }, jose: 'PS512' },
  'rsa-v1_5-sha256': { generate: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', ...RSA }, sign: 'RSASSA-PKCS1-v1_5', jose: 'RS256' },
};

export interface TestAgentOptions {
  /** Origin that serves the agent's key directory. Default "https://agent.test". */
  origin?: string;
  /** Display name. Default: the origin's host. */
  name?: string;
  /**
   * How the agent announces its directory:
   * - "string": `Signature-Agent: "https://…"` (what Cloudflare verifies)
   * - "dictionary": `Signature-Agent: sig1="https://…"` (later IETF drafts)
   * - "none": no header, as with a card network registry (Visa TAP)
   * Default "string".
   */
  signatureAgent?: 'string' | 'dictionary' | 'none';
  /** The key the agent signs with. Default "ed25519". */
  key?: TestKeyType;
  /** URL of the agent's UCP profile. Default: the origin + "/.well-known/ucp". */
  profile?: string;
}

export interface SignOptions {
  /**
   * Sign the UCP way (https://ucp.dev/specification/signatures/) instead of
   * Web Bot Auth: no `tag` and no `alg`, a `UCP-Agent` header naming the
   * agent's profile, and a `Content-Digest` of the body. The signature covers
   * what UCP requires for the request. `created` is added only with `now`.
   */
  ucp?: boolean;
  /** Signature tag. Default "web-bot-auth". */
  tag?: string;
  /** Components to sign. Default: what the tag's profile requires. */
  components?: readonly string[];
  /** Default: a random nonce. Pass `null` to omit it. */
  nonce?: string | null;
  /** Signing time in milliseconds. Default now. */
  now?: number;
  /** Seconds until `expires`. Default 60. */
  expiresIn?: number;
  /** Signature label. Default "sig1". */
  label?: string;
  /** How to write the `alg` parameter. Default: the registered name for the key, e.g. "ed25519". */
  alg?: string;
}

export interface TestAgent {
  origin: string;
  /** The key id the agent signs with (JWK thumbprint). */
  keyId: string;
  publicJwk: JsonWebKey;
  /** The key directory document the agent would publish. */
  directory(): { keys: JsonWebKey[] };
  /** URL of the agent's UCP profile, as it sends it in `UCP-Agent`. */
  profileUrl: string;
  /** The UCP profile document the agent would publish: its keys, each with a `kid`. */
  profile(): { keys: JsonWebKey[] };
  /** A `TrustedAgent` entry for `createOpenbuy`. Pass `{ keys: true }` to embed the key (no directory fetch). */
  trusted(options?: { network?: TrustedAgent['network']; keys?: boolean }): TrustedAgent;
  /** Return a signed copy of the request. */
  sign(request: Request, options?: SignOptions): Promise<Request>;
}

/** Create an agent with a fresh key (Ed25519 unless `key` says otherwise). */
export async function createTestAgent(options: TestAgentOptions = {}): Promise<TestAgent> {
  const origin = new URL(options.origin ?? 'https://agent.test').origin;
  const mode = options.signatureAgent ?? 'string';
  const keyType = options.key ?? 'ed25519';
  const kind = KEY_TYPES[keyType];
  const profileUrl = new URL(options.profile ?? '/.well-known/ucp', origin).href;
  const pair = (await crypto.subtle.generateKey(kind.generate, true, ['sign', 'verify'])) as CryptoKeyPair;
  const exported = normalizePublicJwk(await crypto.subtle.exportKey('jwk', pair.publicKey));
  // An RSA key can sign in several ways, so it says which one it is for.
  const publicJwk: JsonWebKey = exported.kty === 'RSA' ? { ...exported, alg: kind.jose } : exported;
  const keyId = await jwkThumbprint(publicJwk);
  // WebCrypto writes ECDSA signatures as raw r||s, which is what RFC 9421 and JOSE ask for.
  const signWith = async (data: Uint8Array) => new Uint8Array(await crypto.subtle.sign(kind.sign, pair.privateKey, data as BufferSource));

  return {
    origin,
    keyId,
    publicJwk,
    directory: () => ({ keys: [publicJwk] }),
    profileUrl,
    profile: () => ({ keys: [{ ...publicJwk, kid: keyId, use: 'sig', alg: kind.jose } as JsonWebKey] }),
    trusted: (trustedOptions = {}) => ({
      name: options.name ?? new URL(origin).host,
      profile: profileUrl,
      ...(mode === 'none' ? {} : { origin }),
      ...(trustedOptions.network ? { network: trustedOptions.network } : {}),
      ...(trustedOptions.keys || mode === 'none' ? { keys: [publicJwk] } : {}),
    }),
    async sign(request, signOptions = {}) {
      const label = signOptions.label ?? 'sig1';
      const headers = new Headers(request.headers);
      // The signature covers the method, URL and headers only, so sign a copy without the body.
      const unsigned = () => new Request(request.url, { method: request.method, headers });

      if (signOptions.ucp) {
        headers.set('ucp-agent', `profile=${JSON.stringify(profileUrl)}`);
        const body = request.body === null ? undefined : new Uint8Array(await request.clone().arrayBuffer());
        const components = ['@method', '@authority', '@path'];
        if (new URL(request.url).search !== '') components.push('@query');
        components.push('ucp-agent');
        if (headers.has('idempotency-key')) components.push('idempotency-key');
        if (body && body.length > 0) {
          const digest = Buffer.from(await crypto.subtle.digest('SHA-256', body)).toString('base64');
          headers.set('content-digest', `sha-256=:${digest}:`);
          if (!headers.has('content-type')) headers.set('content-type', 'application/json');
          components.push('content-digest', 'content-type');
        }
        const fields = await createSignature(unsigned(), {
          label,
          components: signOptions.components ?? components,
          parameters: {
            keyid: keyId,
            ...(signOptions.now === undefined ? {} : { created: Math.floor(signOptions.now / 1000) }),
          },
          signer: { algorithm: keyType, sign: signWith },
        });
        return new Request(request, { headers: appendSignature(headers, fields) });
      }

      const tag = signOptions.tag ?? 'web-bot-auth';
      const created = Math.floor((signOptions.now ?? Date.now()) / 1000);
      const components: (string | ReturnType<typeof component>)[] = [
        ...(signOptions.components ?? (tag === 'web-bot-auth' ? ['@authority'] : ['@authority', '@path'])),
      ];
      if (mode === 'string') {
        headers.set('signature-agent', JSON.stringify(origin));
        components.push('signature-agent');
      } else if (mode === 'dictionary') {
        headers.set('signature-agent', `${label}=${JSON.stringify(origin)}`);
        components.push(component('signature-agent', { key: label }));
      }

      const nonce = signOptions.nonce === undefined ? crypto.randomUUID() : signOptions.nonce;
      const alg = signOptions.alg ?? keyType;
      const fields = await createSignature(unsigned(), {
        label,
        components,
        parameters: {
          created,
          expires: created + (signOptions.expiresIn ?? 60),
          keyid: keyId,
          alg,
          ...(nonce === null ? {} : { nonce }),
          tag,
        },
        // The library insists that `alg` equals the signer's name, so answer to the one asked for.
        signer: { algorithm: alg, sign: signWith },
      });
      return new Request(request, { headers: appendSignature(headers, fields) });
    },
  };
}

/** A `fetch` that serves the key directories and UCP profiles of the given test agents, and nothing else. */
export function directoryFetch(...agents: TestAgent[]): typeof fetch {
  return async (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const withProfile = agents.find((a) => a.profileUrl === url.href);
    if (withProfile) return Response.json(withProfile.profile());
    const agent = agents.find((a) => a.origin === url.origin && url.pathname === DIRECTORY_PATH);
    return agent
      ? Response.json(agent.directory(), {
          headers: { 'content-type': 'application/http-message-signatures-directory+json' },
        })
      : new Response('Not found', { status: 404 });
  };
}
