import type { Approval } from './approvals.ts';
import type { Decision } from './model.ts';

/** What is remembered for an `Idempotency-Key`. */
export interface IdempotencyRecord {
  /** Hash of the request the key was first used with. */
  fingerprint: string;
  decision: Decision;
}

/**
 * State the SDK needs between requests. `createMemoryStore()` keeps it in
 * memory, which is right for one server process. With several instances or
 * serverless functions, implement this interface over a shared store (Redis,
 * a database) so limits, replay protection and approvals hold across them.
 */
export interface OpenbuyStore {
  /** Count one attempt for `key` and return how many fall inside the last `windowMs`. */
  countAttempt(key: string, nowMs: number, windowMs: number): Promise<number>;
  /** Block `key` until `untilMs`. */
  block(key: string, untilMs: number): Promise<void>;
  /** Time until which `key` is blocked, or 0. */
  blockedUntil(key: string): Promise<number>;
  /** Record a signature nonce for `ttlSeconds`; resolves to true if it was already recorded. */
  seenNonce(key: string, nowMs: number, ttlSeconds: number): Promise<boolean>;
  /** Minor units already spent by `agentKey` in `period` ("YYYY-MM" for a month, "YYYY-MM-DD" for a day). */
  spent(agentKey: string, period: string): Promise<number>;
  addSpend(agentKey: string, period: string, amount: number): Promise<void>;
  /** The decision stored for an idempotency key, if it is still remembered. */
  getIdempotent(key: string, nowMs: number): Promise<IdempotencyRecord | undefined>;
  saveIdempotent(key: string, record: IdempotencyRecord, expiresAtMs: number): Promise<void>;
  saveApproval(approval: Approval): Promise<void>;
  getApproval(id: string): Promise<Approval | undefined>;
  /** Most recent approvals first. */
  listApprovals(limit?: number): Promise<Approval[]>;
  /** Keep the decision for the log of every attempt. */
  saveDecision(decision: Decision): Promise<void>;
  /** Most recent decisions first. */
  listDecisions(limit?: number): Promise<Decision[]>;
}

export interface MemoryStoreOptions {
  /** How many decisions and approvals to keep. Default 500 each. */
  maxEntries?: number;
}

/** In-memory `OpenbuyStore` for a single process. */
export function createMemoryStore(options: MemoryStoreOptions = {}): OpenbuyStore {
  const maxEntries = options.maxEntries ?? 500;
  const attempts = new Map<string, number[]>();
  const blocks = new Map<string, number>();
  const nonces = new Map<string, number>();
  const spend = new Map<string, number>();
  const idempotent = new Map<string, { record: IdempotencyRecord; expiresAtMs: number }>();
  const approvals = new Map<string, Approval>();
  const decisions: Decision[] = [];

  return {
    async countAttempt(key, nowMs, windowMs) {
      const recent = (attempts.get(key) ?? []).filter((at) => at > nowMs - windowMs);
      recent.push(nowMs);
      attempts.set(key, recent);
      return recent.length;
    },
    async block(key, untilMs) {
      blocks.set(key, untilMs);
    },
    async blockedUntil(key) {
      return blocks.get(key) ?? 0;
    },
    async seenNonce(key, nowMs, ttlSeconds) {
      for (const [k, expiresAt] of nonces) if (expiresAt <= nowMs) nonces.delete(k);
      if (nonces.has(key)) return true;
      nonces.set(key, nowMs + ttlSeconds * 1000);
      return false;
    },
    async spent(agentKey, period) {
      return spend.get(`${agentKey}|${period}`) ?? 0;
    },
    async addSpend(agentKey, period, amount) {
      const key = `${agentKey}|${period}`;
      spend.set(key, (spend.get(key) ?? 0) + amount);
    },
    async getIdempotent(key, nowMs) {
      const entry = idempotent.get(key);
      if (entry && entry.expiresAtMs <= nowMs) idempotent.delete(key);
      return entry && entry.expiresAtMs > nowMs ? entry.record : undefined;
    },
    async saveIdempotent(key, record, expiresAtMs) {
      idempotent.set(key, { record, expiresAtMs });
    },
    async saveApproval(approval) {
      approvals.delete(approval.id); // re-insert so the newest write is last
      approvals.set(approval.id, approval);
      for (const id of approvals.keys()) {
        if (approvals.size <= maxEntries) break;
        approvals.delete(id);
      }
    },
    async getApproval(id) {
      return approvals.get(id);
    },
    async listApprovals(limit = 50) {
      return [...approvals.values()].reverse().slice(0, limit);
    },
    async saveDecision(decision) {
      decisions.unshift(decision);
      decisions.length = Math.min(decisions.length, maxEntries);
    },
    async listDecisions(limit = 50) {
      return decisions.slice(0, limit);
    },
  };
}
