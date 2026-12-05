import type { Stage } from '../model.ts';

/**
 * Web Bot Auth, Visa Trusted Agent Protocol and Mastercard Agent Pay are all
 * RFC 9421 HTTP Message Signatures with different parameters. The `tag`
 * parameter of the signature picks the profile, so one verifier covers them all.
 */
export interface SignatureProfile {
  /** Protocol family: plain Web Bot Auth, or the card networks' commerce tags on top of it. */
  family: 'web-bot-auth' | 'agent-commerce';
  /** Stages a signature with this tag may be used for. */
  stages: readonly Stage[];
  /** Components that must be covered by the signature. */
  requiredComponents: readonly string[];
  /** Whether a `nonce` is mandatory (replay protection). A nonce is checked whenever present. */
  requireNonce: boolean;
  /** Longest accepted `expires - created`, in seconds. */
  maxWindowSeconds: number;
}

/**
 * Default profiles.
 *
 * - `web-bot-auth`: identity only, valid for any stage. The signature must
 *   cover `@authority`, plus `signature-agent` when that header is sent.
 * - `agent-browser-auth` / `agent-payer-auth`: the tags Visa TAP defines for
 *   browsing and paying; Cloudflare documents the same pair for Mastercard
 *   Agent Pay. A browsing signature is not accepted at checkout. Visa's sample
 *   agent signs `@authority` and `@path` with an 8-minute window.
 *
 * Add or override profiles with `OpenbuyOptions.signatureProfiles`.
 */
export const DEFAULT_SIGNATURE_PROFILES: Readonly<Record<string, SignatureProfile>> = {
  'web-bot-auth': {
    family: 'web-bot-auth',
    stages: ['browse', 'cart', 'checkout'],
    requiredComponents: ['@authority'],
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
};
