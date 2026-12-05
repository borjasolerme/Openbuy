import type { IdentityProtocol, Stage } from '../model.ts';

/**
 * Web Bot Auth, Visa Trusted Agent Protocol and Mastercard Agent Pay are all
 * RFC 9421 HTTP Message Signatures with different parameters. The `tag`
 * parameter of the signature picks the profile, so one verifier covers them all.
 */
export interface SignatureProfile {
  /** Protocol family: plain Web Bot Auth, or the card networks' commerce tags on top of it. */
  family: 'web-bot-auth' | 'agent-commerce';
  /** The protocol a commerce tag belongs to, when the tag alone says so. Default: decided by the agent's network. */
  protocol?: IdentityProtocol;
  /** Stages a signature with this tag may be used for. */
  stages: readonly Stage[];
  /**
   * Components the signature must cover. A nested list means "at least one of
   * these": `[['@authority', '@target-uri']]`.
   */
  requiredComponents: readonly (string | readonly string[])[];
  /** Whether a `nonce` is mandatory (replay protection). A nonce is checked whenever present. */
  requireNonce: boolean;
  /** Longest accepted `expires - created`, in seconds. */
  maxWindowSeconds: number;
}

/**
 * Default profiles.
 *
 * - `web-bot-auth`: identity only, valid for any stage. Following the IETF
 *   draft, the signature must cover `@authority` or `@target-uri`, plus
 *   `signature-agent` when that header is sent, and should not be valid for
 *   more than 24 hours.
 * - `agent-browser-auth` / `agent-payer-auth`: the tags Visa TAP defines for
 *   browsing and paying; Cloudflare documents the same pair for Mastercard
 *   Agent Pay. A browsing signature is not accepted at checkout. Visa's sample
 *   agent signs `@authority` and `@path` with an 8-minute window.
 *
 * - `agent-pay-auth`: Mastercard Agent Pay's tag. Mastercard's materials
 *   write it both `agent-pay-auth` and `Agent-pay-auth`, so tags are matched
 *   without regard to case. Mastercard has one tag for browsing and paying.
 *   Its required components and validity window are not published, so this
 *   profile uses the Web Bot Auth ones, plus a nonce.
 *
 * Tag names are matched case-insensitively. Add or override profiles with
 * `OpenbuyOptions.signatureProfiles`.
 */
export const DEFAULT_SIGNATURE_PROFILES: Readonly<Record<string, SignatureProfile>> = {
  'web-bot-auth': {
    family: 'web-bot-auth',
    stages: ['browse', 'cart', 'checkout'],
    requiredComponents: [['@authority', '@target-uri']],
    requireNonce: false,
    maxWindowSeconds: 24 * 60 * 60,
  },
  'agent-browser-auth': {
    family: 'agent-commerce',
    stages: ['browse', 'cart'],
    requiredComponents: ['@authority', '@path'],
    requireNonce: true,
    maxWindowSeconds: 8 * 60,
  },
  'agent-payer-auth': {
    family: 'agent-commerce',
    stages: ['browse', 'cart', 'checkout'],
    requiredComponents: ['@authority', '@path'],
    requireNonce: true,
    maxWindowSeconds: 8 * 60,
  },
  'agent-pay-auth': {
    family: 'agent-commerce',
    protocol: 'mastercard-agent-pay',
    stages: ['browse', 'cart', 'checkout'],
    requiredComponents: [['@authority', '@target-uri']],
    requireNonce: true,
    maxWindowSeconds: 24 * 60 * 60,
  },
};

/** Look a tag up without regard to case: `Agent-pay-auth` and `agent-pay-auth` are the same tag. */
export function findSignatureProfile(
  profiles: Readonly<Record<string, SignatureProfile>>,
  tag: string,
): { tag: string; profile: SignatureProfile } | undefined {
  const wanted = tag.toLowerCase();
  for (const [name, profile] of Object.entries(profiles)) {
    if (name.toLowerCase() === wanted) return { tag: name, profile };
  }
  return undefined;
}
