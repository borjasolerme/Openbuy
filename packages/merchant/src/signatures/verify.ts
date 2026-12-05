import { isSignatureError, verifySignature, type Verifier } from 'http-message-sig';
import type { AgentIdentity, IdentityProtocol, Network } from '../model.ts';
import { DIRECTORY_PATH, type KeyDirectory } from './directory.ts';
import { algorithmFor, HTTP_SIGNATURE_ALGORITHMS, jwkThumbprint, verifyWithJwk } from './keys.ts';
import { findSignatureProfile, type SignatureProfile } from './profiles.ts';
import { parseSignatureAgent, type SignatureAgent } from './signature-agent.ts';

/** An agent (or agent platform) whose signatures the store accepts. */
export interface TrustedAgent {
  /** Display name, e.g. "chatgpt.com". */
  name: string;
  /**
   * The agent's UCP profile URL, exactly as it sends it in `UCP-Agent: profile="…"`.
   * Required to accept its UCP signatures: its keys are read from that document.
   */
  profile?: string;
  /** `Signature-Agent` origin, e.g. "https://chatgpt.com". Required to match agents that send that header. */
  origin?: string;
  /** Key directory URL. Defaults to `origin` + the well-known directory path. */
  directoryUrl?: string;
  /** Set when the keys come from a card network's agent registry. */
  network?: Network;
  /** Keys known in advance, for registries without a public directory. */
  keys?: readonly JsonWebKey[];
}

export interface VerifyContext {
  trustedAgents: readonly TrustedAgent[];
  profiles: Readonly<Record<string, SignatureProfile>>;
  directory: KeyDirectory;
  /** Tolerated clock difference, in seconds. */
  clockSkewSeconds: number;
  /** Current time in milliseconds. */
  now: () => number;
  /** Record a nonce; resolves to true if it was already seen (a replay). */
  seenNonce: (key: string, ttlSeconds: number) => Promise<boolean>;
  abortSignal?: AbortSignal;
}

type InvalidIdentity = Extract<AgentIdentity, { status: 'invalid' }>;

/** The identity a UCP signature is recorded under: UCP signatures carry no `tag`. */
export const UCP_TAG = 'ucp';

/** A UCP signature older than this is not accepted, when it says when it was created. */
const UCP_MAX_AGE_SECONDS = 24 * 60 * 60;

/** Internal: a verification failure with the code to report. */
class Failure extends Error {
  constructor(
    readonly code: InvalidIdentity['code'],
    message: string,
  ) {
    super(message);
  }
}

const invalid = (code: InvalidIdentity['code'], reason: string): InvalidIdentity => ({
  status: 'invalid',
  code,
  reason,
});

function toInvalid(error: unknown): InvalidIdentity {
  if (error instanceof Failure) return invalid(error.code, error.message);
  if (isSignatureError(error)) {
    if (error.cause instanceof Failure) return invalid(error.cause.code, error.cause.message);
    const cause = error.cause instanceof Error ? `: ${error.cause.message}` : '';
    return invalid('invalid_signature', `${error.message}${cause}`);
  }
  throw error;
}

/** Labels in a Signature-Input header, e.g. `sig1=(...), sig2=(...)` → ["sig1", "sig2"]. */
function signatureLabels(signatureInput: string): string[] {
  return [...signatureInput.matchAll(/(?:^|,)\s*([a-z*][a-z0-9_.*-]*)\s*=\s*\(/g)].map((m) => m[1] as string);
}

const staticKeyCache = new WeakMap<TrustedAgent, Promise<Map<string, JsonWebKey>>>();

function staticKeys(agent: TrustedAgent): Promise<Map<string, JsonWebKey>> {
  let cached = staticKeyCache.get(agent);
  if (!cached) {
    cached = (async () => {
      const keys = new Map<string, JsonWebKey>();
      for (const jwk of agent.keys ?? []) {
        keys.set(await jwkThumbprint(jwk), jwk);
        const kid = (jwk as { kid?: unknown }).kid;
        if (typeof kid === 'string') keys.set(kid, jwk);
      }
      return keys;
    })();
    staticKeyCache.set(agent, cached);
  }
  return cached;
}

function sameOrigin(a: string, b: string): boolean {
  try {
    return new URL(a).origin === new URL(b).origin;
  } catch {
    return false;
  }
}

/**
 * Check 2, "Who are you?": verify the request's HTTP Message Signature
 * (RFC 9421) against the keys of the store's trusted agents.
 *
 * - No signature headers → `unknown` (not an error).
 * - Anything wrong with a signature that was sent → `invalid`.
 */
export async function verifyAgentSignature(request: Request, context: VerifyContext): Promise<AgentIdentity> {
  // An RFC 9421 signature always comes with Signature-Input. A `Signature`
  // header alone is something else (ACP has its own), so it is not ours to judge.
  const signatureInput = request.headers.get('signature-input');
  if (signatureInput === null) return { status: 'unknown' };
  if (request.headers.get('signature') === null) {
    return invalid('invalid_signature', 'Signature-Input was sent without a Signature');
  }

  let signatureAgent: SignatureAgent | undefined;
  const signatureAgentHeader = request.headers.get('signature-agent');
  if (signatureAgentHeader !== null) {
    try {
      signatureAgent = parseSignatureAgent(signatureAgentHeader);
    } catch (error) {
      return invalid('invalid_signature', (error as Error).message);
    }
  }

  // With several signatures on one request, accept the first one that verifies.
  const labels = signatureLabels(signatureInput);
  const candidates: (string | undefined)[] = labels.length > 1 ? labels : [undefined];
  let failure: InvalidIdentity | undefined;
  for (const label of candidates) {
    try {
      // A signature without a `tag`, on a request that names a UCP profile, is a UCP signature.
      return hasTag(signatureInput, label) || request.headers.get('ucp-agent') === null
        ? await verifyOne(request, context, signatureAgent, label)
        : await verifyUcp(request, context, label);
    } catch (error) {
      failure = toInvalid(error);
    }
  }
  return failure as InvalidIdentity;
}

/** Whether the signature with this label (or the only one) has a `tag` parameter. */
function hasTag(signatureInput: string, label: string | undefined): boolean {
  const members = [...signatureInput.matchAll(/(?:^|,)\s*([a-z*][a-z0-9_.*-]*)\s*=\s*\([^)]*\)([^,]*)/g)];
  const member = label === undefined ? members[0] : members.find((m) => m[1] === label);
  return member !== undefined && /;\s*tag\s*=/.test(member[2] as string);
}

/** The verifier for a key: its algorithm follows from the key, and must agree with the `alg` the signature named. */
function verifierFor(jwk: JsonWebKey, claimed: string | undefined): Verifier {
  let algorithm;
  try {
    algorithm = algorithmFor(jwk, claimed);
  } catch (error) {
    throw new Failure('invalid_signature', (error as Error).message);
  }
  return {
    // Agents write Ed25519 as "ed25519" (the registered name) or "Ed25519": answer to the name used.
    algorithm: claimed ?? (algorithm.rfc9421 as string),
    verify: (data: Uint8Array, signature: Uint8Array) => verifyWithJwk(jwk, algorithm, data, signature),
  };
}

const DIGESTS: Record<string, string> = { 'sha-256': 'SHA-256', 'sha-512': 'SHA-512' };

/**
 * When a signature covers `content-digest`, the header is authentic, but the
 * body still has to match it (RFC 9530). Without this check a signed request
 * could carry any body.
 */
async function checkContentDigest(request: Request): Promise<void> {
  const header = request.headers.get('content-digest');
  if (header === null) throw new Failure('invalid_signature', 'The signature covers content-digest, but the header is missing');
  if (request.bodyUsed) {
    throw new Failure(
      'invalid_signature',
      'The request body was read before the signature was checked, so its Content-Digest cannot be verified. Call evaluate first, or pass a clone',
    );
  }
  const body = new Uint8Array(await request.clone().arrayBuffer());
  const entries = [...header.matchAll(/([a-z0-9-]+)\s*=\s*:([A-Za-z0-9+/=]*):/g)].filter((m) => DIGESTS[m[1] as string] !== undefined);
  if (entries.length === 0) throw new Failure('invalid_signature', 'Content-Digest must use sha-256 or sha-512');
  for (const [, name, expected] of entries) {
    const actual = Buffer.from(await crypto.subtle.digest(DIGESTS[name as string] as string, body)).toString('base64');
    if (actual !== expected) throw new Failure('invalid_signature', 'The request body does not match its Content-Digest');
  }
}

async function verifyOne(
  request: Request,
  context: VerifyContext,
  signatureAgent: SignatureAgent | undefined,
  label: string | undefined,
): Promise<AgentIdentity> {
  const nowSeconds = Math.floor(context.now() / 1000);
  let resolved: { agent: TrustedAgent; profile: SignatureProfile; tag: string; origin?: string } | undefined;

  const verified = await verifySignature(request, {
    ...(label === undefined ? {} : { label }),
    policy: {
      algorithms: HTTP_SIGNATURE_ALGORITHMS,
      // Which components are required depends on the tag, so `validate` checks them.
      requiredComponents: [],
      requiredParameters: ['created', 'expires', 'keyid', 'tag'],
      clockSkew: context.clockSkewSeconds,
      now: nowSeconds,
      // Runs only after the signature verified cryptographically.
      async validate(sig) {
        const profile = (resolved as NonNullable<typeof resolved>).profile;
        const covered = (name: string, key?: string) =>
          sig.components.some((c) => c.name === name && (key === undefined || c.parameters.key === key));

        for (const required of profile.requiredComponents) {
          const anyOf = typeof required === 'string' ? [required] : required;
          if (!anyOf.some((name) => covered(name))) {
            throw new Failure('invalid_signature', `Signature must cover ${anyOf.join(' or ')}`);
          }
        }
        if (signatureAgent) {
          const key = signatureAgent.format === 'dictionary' ? sig.label : undefined;
          if (!covered('signature-agent', key)) {
            throw new Failure('invalid_signature', 'Signature must cover the signature-agent header');
          }
        }
        if (profile.requireNonce && typeof sig.parameters.nonce !== 'string') {
          throw new Failure('invalid_signature', `Tag ${String(sig.parameters.tag)} requires a nonce`);
        }
        const window = (sig.parameters.expires as number) - (sig.parameters.created as number);
        if (window <= 0 || window > profile.maxWindowSeconds) {
          throw new Failure('invalid_signature', `Signature validity must be within ${profile.maxWindowSeconds}s`);
        }
        if (covered('content-digest')) await checkContentDigest(request);
      },
    },
    async resolveVerifier(candidate) {
      const { tag, keyid } = candidate.parameters;
      const known = typeof tag === 'string' ? findSignatureProfile(context.profiles, tag) : undefined;
      if (!known) throw new Failure('invalid_signature', `Unknown signature tag ${JSON.stringify(tag)}`);
      const { profile } = known;
      if (typeof keyid !== 'string') throw new Failure('invalid_signature', 'keyid must be a string');

      const origin =
        signatureAgent?.format === 'string' ? signatureAgent.url : signatureAgent?.byLabel.get(candidate.label);
      if (signatureAgent && origin === undefined) {
        throw new Failure('invalid_signature', `Signature-Agent has no entry for ${candidate.label}`);
      }

      const found = await findKey(context, keyid, origin);
      resolved = {
        agent: found.agent,
        profile,
        tag: known.tag,
        ...(origin === undefined ? {} : { origin: new URL(origin).origin }),
      };
      return verifierFor(found.jwk, candidate.algorithm);
    },
  });

  const { agent, profile, tag, origin } = resolved as NonNullable<typeof resolved>;
  const keyId = verified.parameters.keyid as string;
  const nonce = typeof verified.parameters.nonce === 'string' ? verified.parameters.nonce : undefined;

  if (nonce !== undefined) {
    const ttl = (verified.parameters.expires as number) - nowSeconds + context.clockSkewSeconds;
    if (await context.seenNonce(`${keyId}:${nonce}`, Math.max(ttl, 1))) {
      throw new Failure('replayed_signature', 'This signature was already used');
    }
  }

  const protocol: IdentityProtocol =
    profile.family === 'web-bot-auth'
      ? 'web-bot-auth'
      : (profile.protocol ?? (agent.network === 'mastercard' ? 'mastercard-agent-pay' : 'visa-tap'));

  return {
    status: 'verified',
    name: agent.name,
    keyId,
    tag, // as the profile names it, whatever case the agent used
    protocol,
    ...(origin === undefined ? {} : { origin }),
    ...(agent.network === undefined ? {} : { network: agent.network }),
    ...(nonce === undefined ? {} : { nonce }),
  };
}

/** The profile URL in a `UCP-Agent: profile="https://…"` header (an RFC 8941 dictionary). */
function ucpProfileUrl(header: string): string {
  const match = /(?:^|,)\s*profile\s*=\s*"((?:[^"\\]|\\.)*)"/.exec(header);
  if (!match) throw new Failure('invalid_signature', 'UCP-Agent must name a profile: profile="https://…"');
  try {
    return new URL((match[1] as string).replace(/\\(.)/g, '$1')).href;
  } catch {
    throw new Failure('invalid_signature', 'The UCP-Agent profile is not a URL');
  }
}

/**
 * A UCP request signature (https://ucp.dev/specification/signatures/): RFC 9421
 * without a `tag`. The key is found in the `keys` of the profile document the
 * agent names in `UCP-Agent`, by `keyid`, and its type decides the algorithm
 * (ES256 is UCP's baseline). The store accepts only profiles it listed.
 *
 * UCP leaves replay protection to the `Idempotency-Key`, which the signature
 * must cover on every request that changes something: the SDK answers a
 * repeated key with the first decision instead of evaluating again.
 */
async function verifyUcp(request: Request, context: VerifyContext, label: string | undefined): Promise<AgentIdentity> {
  const profileUrl = ucpProfileUrl(request.headers.get('ucp-agent') as string);
  const agent = context.trustedAgents.find((a) => a.profile !== undefined && a.profile === profileUrl);
  if (!agent) throw new Failure('untrusted_agent', `${profileUrl} is not the UCP profile of a trusted agent`);
  const nowSeconds = Math.floor(context.now() / 1000);
  const url = new URL(request.url);
  const hasBody = request.body !== null || Number(request.headers.get('content-length') ?? 0) > 0;

  const verified = await verifySignature(request, {
    ...(label === undefined ? {} : { label }),
    policy: {
      algorithms: HTTP_SIGNATURE_ALGORITHMS,
      requiredComponents: [],
      requiredParameters: ['keyid'],
      clockSkew: context.clockSkewSeconds,
      now: nowSeconds,
      async validate(sig) {
        const covered = (name: string) => sig.components.some((c) => c.name === name);
        const required = ['@method', '@authority', '@path', 'ucp-agent'];
        if (url.search !== '') required.push('@query');
        if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) required.push('idempotency-key');
        if (hasBody) required.push('content-digest', 'content-type');
        for (const name of required) {
          if (!covered(name)) throw new Failure('invalid_signature', `A UCP signature on this request must cover ${name}`);
        }
        const { created } = sig.parameters;
        if (typeof created === 'number' && nowSeconds - created > UCP_MAX_AGE_SECONDS + context.clockSkewSeconds) {
          throw new Failure('invalid_signature', 'The UCP signature is more than 24 hours old');
        }
        if (covered('content-digest')) await checkContentDigest(request);
      },
    },
    async resolveVerifier(candidate) {
      const { keyid } = candidate.parameters;
      if (typeof keyid !== 'string') throw new Failure('invalid_signature', 'keyid must be a string');
      let jwk = (await staticKeys(agent)).get(keyid);
      if (!jwk) {
        try {
          jwk = await context.directory.findKey(profileUrl, keyid, context.abortSignal);
        } catch (error) {
          throw new Failure('invalid_signature', `Could not load the UCP profile: ${(error as Error).message}`);
        }
      }
      if (!jwk) throw new Failure('invalid_signature', `Key ${keyid} is not in the UCP profile of ${agent.name}`);
      return verifierFor(jwk, candidate.algorithm);
    },
  });

  return {
    status: 'verified',
    name: agent.name,
    keyId: verified.parameters.keyid as string,
    tag: UCP_TAG,
    protocol: 'ucp',
    origin: new URL(profileUrl).origin,
  };
}

async function findKey(
  context: VerifyContext,
  keyId: string,
  origin: string | undefined,
): Promise<{ agent: TrustedAgent; jwk: JsonWebKey }> {
  const fromAgent = async (agent: TrustedAgent, directoryUrl: string | undefined) => {
    const known = (await staticKeys(agent)).get(keyId);
    if (known || directoryUrl === undefined) return known;
    try {
      return await context.directory.findKey(directoryUrl, keyId, context.abortSignal);
    } catch (error) {
      throw new Failure('invalid_signature', `Could not load the key directory: ${(error as Error).message}`);
    }
  };

  if (origin !== undefined) {
    // The agent named its directory: it must be one the store trusts.
    const agent = context.trustedAgents.find((a) => a.origin !== undefined && sameOrigin(a.origin, origin));
    if (!agent) throw new Failure('untrusted_agent', `${origin} is not a trusted agent`);
    const jwk = await fromAgent(agent, agent.directoryUrl ?? new URL(DIRECTORY_PATH, origin).href);
    if (!jwk) throw new Failure('invalid_signature', `Key ${keyId} is not in the directory of ${agent.name}`);
    return { agent, jwk };
  }

  // No Signature-Agent (e.g. a card network registry): search the configured keys and directories.
  for (const agent of context.trustedAgents) {
    const jwk = await fromAgent(agent, agent.directoryUrl);
    if (jwk) return { agent, jwk };
  }
  throw new Failure('untrusted_agent', `Key ${keyId} does not belong to a trusted agent`);
}
