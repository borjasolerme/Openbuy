/**
 * In-memory attempt log per store, with live subscribers (server only).
 *
 * The demo has no database: the log lives in this process and resets on
 * restart. Real decisions should be recorded with recordAttempt(). Until then
 * the demo store is filled by a simulator decided by the SDK's own rules, and
 * it only runs while someone is watching the dashboard.
 */
import { decideCheckout, DEFAULT_POLICY } from '@openbuy/merchant';
import type { ApprovalStatus, Attempt, AttemptBuyer, AttemptCheck, AttemptOrigin, Outcome } from './attempts';
import { formatEur } from './products';
import { PRODUCTS } from './products';
import { isSimulatedStore } from './stores';

const MAX_PER_STORE = 500;
const SEED_COUNT = 48;
const SEED_WINDOW_MS = 24 * 60 * 60 * 1000;
const SIMULATE_EVERY_MS: [number, number] = [2500, 6000];

type Listener = (attempt: Attempt) => void;

interface State {
  byStore: Map<string, Attempt[]>;
  listeners: Map<string, Set<Listener>>;
  timers: Map<string, ReturnType<typeof setTimeout>>;
  counter: number;
}

// Survives hot reloads in dev (module re-evaluation) within one process.
const globalState = globalThis as typeof globalThis & { __openbuyAttempts?: State };
const state: State = (globalState.__openbuyAttempts ??= {
  byStore: new Map(),
  listeners: new Map(),
  timers: new Map(),
  counter: 0,
});

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

/** Newest first. */
export function listAttempts(storeId: string, limit = 200): Attempt[] {
  return [...log(storeId)].reverse().slice(0, limit);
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

/** Calls `listener` for every new attempt of the store. Returns an unsubscribe function. */
export function subscribe(storeId: string, listener: Listener): () => void {
  const set = state.listeners.get(storeId) ?? new Set<Listener>();
  state.listeners.set(storeId, set);
  set.add(listener);
  if (isSimulatedStore(storeId)) startSimulator(storeId);

  return () => {
    set.delete(listener);
    if (set.size === 0) stopSimulator(storeId);
  };
}

/* ------------------------------------------------------------------ */
/* Log and seed                                                        */
/* ------------------------------------------------------------------ */

function log(storeId: string): Attempt[] {
  let entries = state.byStore.get(storeId);
  if (!entries) {
    entries = [];
    state.byStore.set(storeId, entries);
    if (isSimulatedStore(storeId)) seed(storeId, entries);
  }
  return entries;
}

function seed(storeId: string, entries: Attempt[]) {
  const random = mulberry32(hash(storeId));
  const now = Date.now();
  const times = Array.from({ length: SEED_COUNT }, () => Math.round(now - random() * SEED_WINDOW_MS)).sort((a, b) => a - b);
  for (const at of times) {
    entries.push({ ...simulate(storeId, random, at), id: `att_${(++state.counter).toString(36)}seed` });
  }
}

/* ------------------------------------------------------------------ */
/* Simulator (demo store only)                                         */
/* ------------------------------------------------------------------ */

function startSimulator(storeId: string) {
  if (state.timers.has(storeId)) return;
  const tick = () => {
    const attempt = recordAttempt(simulate(storeId, Math.random, Date.now()));
    // The person answers a few seconds later (approve most, sometimes decline or ignore).
    if (attempt.approval === 'pending') {
      setTimeout(() => updateAttempt(storeId, (a) => a.id === attempt.id, { approval: answer(Math.random()) }), 6000 + Math.random() * 8000);
    }
    schedule();
  };
  const schedule = () => {
    const [min, max] = SIMULATE_EVERY_MS;
    state.timers.set(storeId, setTimeout(tick, min + Math.random() * (max - min)));
  };
  schedule();
}

function stopSimulator(storeId: string) {
  clearTimeout(state.timers.get(storeId));
  state.timers.delete(storeId);
}

// Where agents' requests come from: weighted toward Europe and North America.
const ORIGINS: (AttemptOrigin & { weight: number })[] = [
  { city: 'London', country: 'GB', lat: 51.51, lon: -0.13, weight: 6 },
  { city: 'Paris', country: 'FR', lat: 48.86, lon: 2.35, weight: 5 },
  { city: 'Berlin', country: 'DE', lat: 52.52, lon: 13.4, weight: 5 },
  { city: 'Madrid', country: 'ES', lat: 40.42, lon: -3.7, weight: 4 },
  { city: 'Milan', country: 'IT', lat: 45.46, lon: 9.19, weight: 4 },
  { city: 'Amsterdam', country: 'NL', lat: 52.37, lon: 4.9, weight: 3 },
  { city: 'Stockholm', country: 'SE', lat: 59.33, lon: 18.07, weight: 2 },
  { city: 'Warsaw', country: 'PL', lat: 52.23, lon: 21.01, weight: 2 },
  { city: 'Lisbon', country: 'PT', lat: 38.72, lon: -9.14, weight: 2 },
  { city: 'Cork', country: 'IE', lat: 51.9, lon: -8.47, weight: 2 },
  { city: 'New York', country: 'US', lat: 40.71, lon: -74.01, weight: 6 },
  { city: 'San Francisco', country: 'US', lat: 37.77, lon: -122.42, weight: 5 },
  { city: 'Chicago', country: 'US', lat: 41.88, lon: -87.63, weight: 2 },
  { city: 'Toronto', country: 'CA', lat: 43.65, lon: -79.38, weight: 3 },
  { city: 'Mexico City', country: 'MX', lat: 19.43, lon: -99.13, weight: 2 },
  { city: 'São Paulo', country: 'BR', lat: -23.55, lon: -46.63, weight: 3 },
  { city: 'Buenos Aires', country: 'AR', lat: -34.6, lon: -58.38, weight: 1 },
  { city: 'Lagos', country: 'NG', lat: 6.52, lon: 3.38, weight: 1 },
  { city: 'Nairobi', country: 'KE', lat: -1.29, lon: 36.82, weight: 1 },
  { city: 'Cape Town', country: 'ZA', lat: -33.92, lon: 18.42, weight: 1 },
  { city: 'Dubai', country: 'AE', lat: 25.2, lon: 55.27, weight: 2 },
  { city: 'Bengaluru', country: 'IN', lat: 12.97, lon: 77.59, weight: 3 },
  { city: 'Singapore', country: 'SG', lat: 1.35, lon: 103.82, weight: 2 },
  { city: 'Tokyo', country: 'JP', lat: 35.68, lon: 139.69, weight: 3 },
  { city: 'Seoul', country: 'KR', lat: 37.57, lon: 126.98, weight: 2 },
  { city: 'Sydney', country: 'AU', lat: -33.87, lon: 151.21, weight: 2 },
];

// How often each product is bought: cheap items most, so the demo mix is
// mostly paid, some waiting for OK, a few blocked.
const PRODUCT_WEIGHTS: Record<string, number> = { keyboard: 6, headphones: 3, camera: 1 };

const AGENTS = [
  { agent: 'ChatGPT agent', agentOrigin: 'chatgpt.com', verified: true, weight: 6 },
  { agent: 'Openbuy demo agent', agentOrigin: 'agent.openbuy.dev', verified: true, weight: 2 },
  { agent: 'Claude', agentOrigin: null, verified: false, weight: 2 },
];

// Simulated customers (example.com addresses, clearly not real people).
const BUYERS: AttemptBuyer[] = [
  ['Sofia Rossi', 'sofia.rossi'], ['Liam Murphy', 'liam.murphy'], ['Emma Schmidt', 'emma.schmidt'],
  ['Lucas Martin', 'lucas.martin'], ['Chloe Dubois', 'chloe.dubois'], ['Mateo Garcia', 'mateo.garcia'],
  ['Aoife Kelly', 'aoife.kelly'], ['Noah Johnson', 'noah.johnson'], ['Yuki Tanaka', 'yuki.tanaka'],
  ['Priya Sharma', 'priya.sharma'], ['Olivia Brown', 'olivia.brown'], ['Lars Nilsson', 'lars.nilsson'],
  ['Ana Silva', 'ana.silva'], ['Jin-woo Park', 'jinwoo.park'], ['Amara Okafor', 'amara.okafor'],
  ['Hannah Novak', 'hannah.novak'], ['Diego Lopez', 'diego.lopez'], ['Mia Jensen', 'mia.jensen'],
].map(([name, user]) => ({ name, email: `${user}@example.com` }));

const answer = (roll: number): ApprovalStatus => (roll < 0.7 ? 'approved' : roll < 0.85 ? 'declined' : 'expired');

/** The checks the SDK would report for a simulated attempt, stopping at the one that refused. */
function simulatedChecks(agentName: string, verified: boolean, amount: number, decision: { outcome: Outcome; status: number; reason: string }): AttemptCheck[] {
  const checks: AttemptCheck[] = [];
  if (decision.status === 429) return [{ check: 'rate_limit', passed: false, detail: decision.reason }];
  checks.push({ check: 'rate_limit', passed: true, detail: 'Under the limit' });
  if (decision.status === 401) return [...checks, { check: 'identity', passed: false, detail: decision.reason }];
  checks.push({
    check: 'identity',
    passed: true,
    detail: verified ? `${agentName} verified with web-bot-auth` : 'No signature: unknown agent',
  });
  checks.push({ check: 'stage', passed: true, detail: 'checkout' });
  checks.push({
    check: 'rules',
    passed: decision.outcome !== 'blocked',
    detail: decision.outcome === 'paid' ? `${formatEur(amount)} is within the guardrails` : decision.reason,
  });
  return checks;
}

function simulate(storeId: string, random: () => number, at: number): Omit<Attempt, 'id'> {
  const origin = pick(ORIGINS, random);
  const from: AttemptOrigin = { city: origin.city, country: origin.country, lat: origin.lat, lon: origin.lon };
  const { agent: agentName, agentOrigin, verified } = pick(AGENTS, random);
  const agent = { agent: agentName, agentOrigin, verified };
  const product = pick(
    PRODUCTS.map((p) => ({ ...p, weight: PRODUCT_WEIGHTS[p.id] ?? 1 })),
    random,
  );
  const decision = decide(agent.verified, product.price, random());
  const buyer = BUYERS[Math.floor(random() * BUYERS.length)];
  // History is already answered; live attempts start pending (see startSimulator).
  const approval: ApprovalStatus | undefined =
    decision.outcome !== 'needs_approval' ? undefined : random === Math.random ? 'pending' : answer(random());
  return {
    storeId,
    at,
    ...agent,
    productName: product.name,
    amount: product.price,
    from,
    ...decision,
    ...(decision.status === 429 || decision.status === 401 ? { code: decision.status === 429 ? 'rate_limited' : 'invalid_signature' } : {}),
    ...(decision.outcome === 'blocked' ? { code: 'over_limit' } : {}),
    buyer,
    ...(agent.verified ? { protocol: 'web-bot-auth' } : {}),
    policyVersion: DEFAULT_POLICY.version,
    checks: simulatedChecks(agent.agent, agent.verified, product.price, decision),
    ...(approval ? { approval } : {}),
    simulated: true,
  };
}

/**
 * The rules come from the SDK itself (`decideCheckout` with the default
 * guardrails), so simulated traffic is decided exactly like real checkouts.
 * The rate limit and expired signatures are only simulated by chance.
 */
function decide(verified: boolean, amount: number, roll: number): { outcome: Outcome; status: number; reason: string } {
  const { rateLimit } = DEFAULT_POLICY;
  if (roll < 0.05 && rateLimit !== false) {
    return { outcome: 'rejected', status: 429, reason: `More than ${rateLimit.max} attempts in ${rateLimit.windowMs / 1000} s` };
  }
  if (verified && roll < 0.1) return { outcome: 'rejected', status: 401, reason: 'Signature expired' };

  const ruling = decideCheckout(DEFAULT_POLICY, { agent: verified ? 'verified' : 'unknown', amount, currency: 'EUR' });
  if (ruling.outcome === 'reject') return { outcome: 'blocked', status: ruling.status, reason: ruling.reason };
  if (ruling.outcome === 'needs_approval') return { outcome: 'needs_approval', status: 202, reason: ruling.reason };
  return { outcome: 'paid', status: 200, reason: 'Within the rules' };
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function pick<T extends { weight: number }>(items: T[], random: () => number): T {
  let roll = random() * items.reduce((sum, item) => sum + item.weight, 0);
  for (const item of items) {
    roll -= item.weight;
    if (roll <= 0) return item;
  }
  return items[items.length - 1];
}

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Small deterministic PRNG, so the seeded history is the same on every start. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
