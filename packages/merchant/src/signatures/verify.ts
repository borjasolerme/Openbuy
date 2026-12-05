import { isSignatureError, verifySignature, webcrypto } from 'http-message-sig';
import type { AgentIdentity, IdentityProtocol, Network } from '../model.ts';
import { DIRECTORY_PATH, type KeyDirectory } from './directory.ts';
import { importVerifyKey, jwkThumbprint } from './keys.ts';
import { findSignatureProfile, type SignatureProfile } from './profiles.ts';
import { parseSignatureAgent, type SignatureAgent } from './signature-agent.ts';

/** An agent (or agent platform) whose signatures the store accepts. */
export interface TrustedAgent {
  /** Display name, e.g. "chatgpt.com". */
  name: string;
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

/** Spellings of the Ed25519 algorithm name seen in the wild. */
const ED25519_NAMES = ['ed25519', 'Ed25519', 'ED25519'];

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
      return await verifyOne(request, context, signatureAgent, label);
    } catch (error) {
      failure = toInvalid(error);
    }
  }
  return failure as InvalidIdentity;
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
      algorithms: ED25519_NAMES,
      // Which components are required depends on the tag, so `validate` checks them.
      requiredComponents: [],
      requiredParameters: ['created', 'expires', 'keyid', 'tag'],
      clockSkew: context.clockSkewSeconds,
      now: nowSeconds,
      // Runs only after the signature verified cryptographically.
      validate(sig) {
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
      // Agents write the algorithm as "ed25519" (the registered name) or
      // "Ed25519". Both mean the same key type, so answer to the name used.
      const verifier = webcrypto.verifier(await importVerifyKey(found.jwk));
      const claimed = candidate.algorithm;
      return claimed !== undefined && ED25519_NAMES.includes(claimed)
        ? { algorithm: claimed, verify: (data: Uint8Array, signature: Uint8Array) => verifier.verify(data, signature) }
        : verifier;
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
