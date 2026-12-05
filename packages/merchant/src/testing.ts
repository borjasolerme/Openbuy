/**
 * Test helpers: an agent that signs requests the way real agents do, without
 * any network. Import from `@openbuy/merchant/testing`.
 *
 * @example
 * const agent = await createTestAgent({ origin: 'https://agent.test' });
 * const openbuy = createOpenbuy({
 *   merchant: 'Demo store',
 *   trustedAgents: [agent.trusted()],
 *   fetch: directoryFetch(agent),
 * });
 * const decision = await openbuy.evaluate(await agent.sign(request), { amount: 20_000 });
 */
import { appendSignature, component, createSignature, webcrypto } from 'http-message-sig';
import { DIRECTORY_PATH } from './signatures/directory.ts';
import { jwkThumbprint } from './signatures/keys.ts';
import type { TrustedAgent } from './signatures/verify.ts';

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
}

export interface SignOptions {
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
  /** How to write the `alg` parameter. Default "ed25519" (the registered name). */
  alg?: string;
}

export interface TestAgent {
  origin: string;
  /** The key id the agent signs with (JWK thumbprint). */
  keyId: string;
  publicJwk: JsonWebKey;
  /** The key directory document the agent would publish. */
  directory(): { keys: JsonWebKey[] };
  /** A `TrustedAgent` entry for `createOpenbuy`. Pass `{ keys: true }` to embed the key (no directory fetch). */
  trusted(options?: { network?: TrustedAgent['network']; keys?: boolean }): TrustedAgent;
  /** Return a signed copy of the request. */
  sign(request: Request, options?: SignOptions): Promise<Request>;
}

/** Create an agent with a fresh Ed25519 key. */
export async function createTestAgent(options: TestAgentOptions = {}): Promise<TestAgent> {
  const origin = new URL(options.origin ?? 'https://agent.test').origin;
  const mode = options.signatureAgent ?? 'string';
  const pair = (await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify'])) as CryptoKeyPair;
  const { kty, crv, x } = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const publicJwk = { kty, crv, x } as JsonWebKey;
  const keyId = await jwkThumbprint(publicJwk);
  const signer = webcrypto.signer(pair.privateKey);

  return {
    origin,
    keyId,
    publicJwk,
    directory: () => ({ keys: [publicJwk] }),
    trusted: (trustedOptions = {}) => ({
      name: options.name ?? new URL(origin).host,
      ...(mode === 'none' ? {} : { origin }),
      ...(trustedOptions.network ? { network: trustedOptions.network } : {}),
      ...(trustedOptions.keys || mode === 'none' ? { keys: [publicJwk] } : {}),
    }),
    async sign(request, signOptions = {}) {
      const label = signOptions.label ?? 'sig1';
      const tag = signOptions.tag ?? 'web-bot-auth';
      const created = Math.floor((signOptions.now ?? Date.now()) / 1000);
      const headers = new Headers(request.headers);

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
      // The signature covers the method, URL and headers only, so sign a copy without the body.
      const fields = await createSignature(new Request(request.url, { method: request.method, headers }), {
        label,
        components,
        parameters: {
          created,
          expires: created + (signOptions.expiresIn ?? 60),
          keyid: keyId,
          alg: signOptions.alg ?? signer.algorithm,
          ...(nonce === null ? {} : { nonce }),
          tag,
        },
        // The library insists that `alg` equals the signer's name, so answer to the one asked for.
        signer: signOptions.alg ? { algorithm: signOptions.alg, sign: (data) => signer.sign(data) } : signer,
      });
      return new Request(request, { headers: appendSignature(headers, fields) });
    },
  };
}

/** A `fetch` that serves the key directories of the given test agents and nothing else. */
export function directoryFetch(...agents: TestAgent[]): typeof fetch {
  return async (input) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const agent = agents.find((a) => a.origin === url.origin && url.pathname === DIRECTORY_PATH);
    return agent
      ? Response.json(agent.directory(), {
          headers: { 'content-type': 'application/http-message-signatures-directory+json' },
        })
      : new Response('Not found', { status: 404 });
  };
}
