import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { AccountEvent, PolicyInput, ReviewMode } from '@openbuy/merchant';
import { DATA_DIR } from './data-dir';

/**
 * The Openbuy platform's data: accounts, their guardrails, and the events
 * their stores report through the SDK.
 *
 * DEMO STORAGE: one JSON file (demo/.data/platform.json, or the temp folder on Vercel), read once and
 * rewritten on every change. Fine for one server process; a real deployment
 * needs a database.
 */
export interface Account {
  id: string;
  /** Secret key the store's SDK sends as `Authorization: Bearer …`. */
  apiKey: string;
  email: string;
  createdAt: string;
  /** Set in the dashboard's Settings. The SDK gets `storeName` with the guardrails. */
  profile?: StoreProfile;
  /**
   * Set in the dashboard's Settings: whether a decision model reviews the
   * unclear checkouts. The SDK gets it with the guardrails. Absent: off.
   */
  review?: ReviewMode;
  /** Set in Settings: what looks suspicious in this store, in the owner's words. The decision model reads it. */
  reviewPolicy?: string;
}

export interface StoreProfile {
  storeName?: string;
  /** One of CITIES (lib/cities.ts): where the store sits on the globe. */
  city?: string;
}

/** When the account's SDK last read the guardrails and last reported a decision (ISO). In memory only. */
export interface ConnectionStatus {
  lastPolicyReadAt?: string;
  lastEventAt?: string;
}

interface Data {
  accounts: Account[];
  /** Guardrails per account id, as `policyToInput` returns them. Absent: the SDK defaults. */
  policies: Record<string, PolicyInput>;
  /** Most recent first, per account id. */
  events: Record<string, AccountEvent[]>;
}

/** The demo account has a fixed id, so the demo agent can find its store. */
export const DEMO_ACCOUNT_ID = 'acct_demo';
const DEMO_EMAIL = 'demo@openbuy.dev';
const MAX_EVENTS = 500;
const FILE = join(DATA_DIR, 'platform.json');

const globalForPlatform = globalThis as typeof globalThis & { openbuyPlatform?: Data };

function load(): Data {
  if (globalForPlatform.openbuyPlatform) return globalForPlatform.openbuyPlatform;
  let data: Data = { accounts: [], policies: {}, events: {} };
  try {
    data = JSON.parse(readFileSync(FILE, 'utf8')) as Data;
  } catch {
    // First run: start empty.
  }
  globalForPlatform.openbuyPlatform = data;
  return data;
}

function save(data: Data): void {
  mkdirSync(dirname(FILE), { recursive: true });
  writeFileSync(FILE, JSON.stringify(data, null, 2));
}

const randomKey = () => `ob_test_${Buffer.from(crypto.getRandomValues(new Uint8Array(24))).toString('base64url')}`;

/** The account for an email, created the first time. */
export function accountForEmail(email: string): Account {
  const data = load();
  const normalized = email.trim().toLowerCase();
  let account = data.accounts.find((a) => a.email === normalized);
  if (!account) {
    account = {
      id: normalized === DEMO_EMAIL ? DEMO_ACCOUNT_ID : `acct_${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`,
      apiKey: randomKey(),
      email: normalized,
      createdAt: new Date().toISOString(),
    };
    data.accounts.push(account);
    save(data);
  }
  return account;
}

export function accountById(id: string): Account | undefined {
  if (id === DEMO_ACCOUNT_ID) return accountForEmail(DEMO_EMAIL);
  return load().accounts.find((a) => a.id === id);
}

/** Every account. */
export const listAccounts = (): readonly Account[] => load().accounts;

/** The account a request's `Authorization: Bearer <api key>` belongs to. */
export function accountFromRequest(request: Request): Account | undefined {
  const key = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  return key ? load().accounts.find((a) => a.apiKey === key) : undefined;
}

export const getPolicy = (accountId: string): PolicyInput => load().policies[accountId] ?? {};

export function setPolicy(accountId: string, policy: PolicyInput): void {
  const data = load();
  data.policies[accountId] = policy;
  save(data);
}

export function setProfile(accountId: string, profile: StoreProfile): Account | undefined {
  const data = load();
  const account = data.accounts.find((a) => a.id === accountId);
  if (!account) return undefined;
  account.profile = profile;
  save(data);
  return account;
}

export function setReviewMode(accountId: string, mode: ReviewMode): Account | undefined {
  const data = load();
  const account = data.accounts.find((a) => a.id === accountId);
  if (!account) return undefined;
  account.review = mode;
  save(data);
  return account;
}

export function setReviewPolicy(accountId: string, policy: string): Account | undefined {
  const data = load();
  const account = data.accounts.find((a) => a.id === accountId);
  if (!account) return undefined;
  if (policy) account.reviewPolicy = policy;
  else delete account.reviewPolicy;
  save(data);
  return account;
}

/** Replace the account's API key. The old one stops working at once. */
export function rotateKey(accountId: string): Account | undefined {
  const data = load();
  const account = data.accounts.find((a) => a.id === accountId);
  if (!account) return undefined;
  account.apiKey = randomKey();
  save(data);
  return account;
}

// Kept in memory, not in the file: the SDK reads the guardrails every minute.
const globalForStatus = globalThis as typeof globalThis & { openbuyConnection?: Map<string, ConnectionStatus> };
const connections = (globalForStatus.openbuyConnection ??= new Map());

export const connectionOf = (accountId: string): ConnectionStatus => connections.get(accountId) ?? {};

export function markPolicyRead(accountId: string): void {
  connections.set(accountId, { ...connectionOf(accountId), lastPolicyReadAt: new Date().toISOString() });
}

export function addEvent(accountId: string, event: AccountEvent): void {
  connections.set(accountId, { ...connectionOf(accountId), lastEventAt: new Date().toISOString() });
  const data = load();
  const events = (data.events[accountId] ??= []);
  events.unshift(event);
  events.length = Math.min(events.length, MAX_EVENTS);
  save(data);
}

export const listEvents = (accountId: string, limit = 100): AccountEvent[] => (load().events[accountId] ?? []).slice(0, limit);

/** JSON error in one shape for every platform route. */
export const errorResponse = (status: number, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status });

export const unauthorized = () =>
  errorResponse(401, 'invalid_api_key', 'Send your account API key as Authorization: Bearer <key>');
