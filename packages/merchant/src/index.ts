/**
 * @openbuy/merchant — skeleton.
 *
 * The SDK the store installs: 5 checks on the store's server + a signed receipt.
 * It only uses web-standard Request/Response, so it can run in Next.js, Hono, Bun or Express.
 * Nothing is implemented yet: this file fixes the shape and the numbers from the diagram.
 */

export type Stage = 'browse' | 'cart' | 'checkout';

/** Amounts in cents. */
export interface SpendingRules {
  /** ≤ this pays at once. */
  autoApproveMax: number;
  /** Above this is blocked. In between needs the person's OK. */
  blockAbove: number;
  /** Per calendar month. */
  monthlyLimit: number;
}

/** Verified agents: ≤ €300 pays, €300–500 needs OK, > €500 blocked, €1,000 per month. */
export const DEFAULT_RULES: SpendingRules = {
  autoApproveMax: 30_000,
  blockAbove: 50_000,
  monthlyLimit: 100_000,
};

/** Check 1: more than 5 attempts in 10 s → 429 + block. */
export const DEFAULT_RATE_LIMIT = { max: 5, windowMs: 10_000 };

export type Decision =
  | { outcome: 'allow' }
  | { outcome: 'needs_approval'; reason: string }
  | { outcome: 'reject'; status: 401 | 403 | 429; reason: string };

export interface OpenbuyConfig {
  merchant: string;
  rules?: SpendingRules;
  /** Signature-Agent origins whose signatures are accepted, e.g. ["https://chatgpt.com"]. */
  trustedAgents: string[];
}

/** Check 3: stage from the path. */
export function detectStage(url: string): Stage {
  const { pathname } = new URL(url);
  if (pathname.includes('/checkout')) return 'checkout';
  if (pathname.includes('/cart')) return 'cart';
  return 'browse';
}

export function createOpenbuy(config: OpenbuyConfig) {
  const rules = config.rules ?? DEFAULT_RULES;
  return {
    config,
    rules,
    /**
     * Runs the 5 checks on a request. TODO:
     * 1. rate limit · 2. Web Bot Auth signature · 3. stage · 4. rules · 5. risk (Jev, advisory)
     */
    async evaluate(_request: Request, _input: { amount?: number } = {}): Promise<Decision> {
      throw new Error('Not implemented yet: checks 1–5');
    },
    /** Step 6. TODO: build and sign the receipt (Ed25519). */
    async issueReceipt(_data: Record<string, unknown>): Promise<never> {
      throw new Error('Not implemented yet: signed receipt');
    },
  };
}
