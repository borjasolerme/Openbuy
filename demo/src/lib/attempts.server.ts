/**
 * In-memory attempt log per store, with live subscribers (server only).
 *
 * The log holds what the store's SDK really reported: every decision
 * (recordAttempt) and every answer from the person (updateAttempt). Nothing in
 * it is generated. It lives in this process; after a restart it is refilled
 * from the events the platform keeps on disk (see `loadAttempts` in
 * globe-events.ts).
 */
import type { Attempt } from './attempts';

const MAX_PER_STORE = 500;

type Listener = (attempt: Attempt) => void;

interface State {
  byStore: Map<string, Attempt[]>;
  listeners: Map<string, Set<Listener>>;
  /** Stores whose history was already refilled after a restart. */
  loaded: Set<string>;
  counter: number;
}

// Survives hot reloads in dev (module re-evaluation) within one process.
const globalState = globalThis as typeof globalThis & { __openbuyAttemptLogV2?: State };
const state: State = (globalState.__openbuyAttemptLogV2 ??= {
  byStore: new Map(),
  listeners: new Map(),
  loaded: new Set(),
  counter: 0,
});

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

/** The SDK's default time for the person to answer. An approval nobody answered is not reported, so the log works it out. */
const APPROVAL_TIMEOUT_MS = 10 * 60_000;

/** Newest first. An approval still pending after its time is shown as expired. */
export function listAttempts(storeId: string, limit = 200): Attempt[] {
  const expiredBefore = Date.now() - APPROVAL_TIMEOUT_MS;
  return [...log(storeId)]
    .reverse()
    .slice(0, limit)
    .map((attempt) => (attempt.approval === 'pending' && attempt.at < expiredBefore ? { ...attempt, approval: 'expired' as const } : attempt));
}

/** Adds an attempt and pushes it to everyone watching that store. */
export function recordAttempt(input: Omit<Attempt, 'id'>): Attempt {
  const attempt: Attempt = { ...input, id: `att_${(++state.counter).toString(36)}${Math.random().toString(36).slice(2, 6)}` };
  const entries = log(input.storeId);
  entries.push(attempt);
  if (entries.length > MAX_PER_STORE) entries.splice(0, entries.length - MAX_PER_STORE);
  for (const listener of state.listeners.get(input.storeId) ?? []) listener(attempt);
  return attempt;
}

/**
 * Merges `patch` into the newest attempt of the store that matches, and pushes
 * the updated attempt (same id) to everyone watching. Returns it, if found.
 */
export function updateAttempt(storeId: string, match: (attempt: Attempt) => boolean, patch: Partial<Attempt>): Attempt | undefined {
  const entries = log(storeId);
  for (let i = entries.length - 1; i >= 0; i--) {
    if (!match(entries[i])) continue;
    entries[i] = { ...entries[i], ...patch, id: entries[i].id, storeId };
    for (const listener of state.listeners.get(storeId) ?? []) listener(entries[i]);
    return entries[i];
  }
  return undefined;
}

/** Calls `listener` for every new or updated attempt of the store. Returns an unsubscribe function. */
export function subscribe(storeId: string, listener: Listener): () => void {
  const set = state.listeners.get(storeId) ?? new Set<Listener>();
  state.listeners.set(storeId, set);
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}

/**
 * True the first time it is called for a store in this process, false after:
 * the caller then refills the store's history, exactly once.
 */
export function claimLoad(storeId: string): boolean {
  if (state.loaded.has(storeId)) return false;
  state.loaded.add(storeId);
  return true;
}

function log(storeId: string): Attempt[] {
  let entries = state.byStore.get(storeId);
  if (!entries) {
    entries = [];
    state.byStore.set(storeId, entries);
  }
  return entries;
}
