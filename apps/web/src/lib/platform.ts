import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { AccountEvent, PolicyInput, ReviewMode } from '@openbuy/merchant';
import { auth } from './auth';
import { sql } from './db';

/**
 * The Openbuy platform's data: accounts, their guardrails and settings, and
 * the events their stores report through the SDK. In Postgres (db/schema.sql).
 *
 * Two ways in:
 * - the store's SDK sends the account's API key (`Authorization: Bearer …`)
 * - the dashboard sends the signed-in user's session cookie
 */
export interface Account {
  id: string;
  userId: string;
  email: string;
  createdAt: string;
  /** Last 4 characters of the active API key. Null until one is created. */
  keyHint: string | null;
  /** Set in Settings. The SDK gets `storeName` with the guardrails. */
  profile: StoreProfile;
  /** Set in Settings: whether a decision model reviews the unclear checkouts. */
  review: ReviewMode;
  /** Set in Settings: what looks suspicious in this store, in the owner's words. The decision model reads it. */
  reviewPolicy?: string;
  /** As `policyToInput` returns it. Empty: the SDK defaults. */
  policy: PolicyInput;
  connection: ConnectionStatus;
}

export interface StoreProfile {
  storeName?: string;
  /** One of CITIES (lib/cities.ts): where the store sits on the globe. */
  city?: string;
}

/** When the account's SDK last read the guardrails and last reported a decision (ISO). */
export interface ConnectionStatus {
  lastPolicyReadAt?: string;
  lastEventAt?: string;
}

interface AccountRow {
  id: string;
  user_id: string;
  email: string;
  created_at: Date;
  api_key_hint: string | null;
  store_name: string | null;
  city: string | null;
  review_mode: ReviewMode;
  review_policy: string | null;
  policy: PolicyInput;
  policy_read_at: Date | null;
  event_at: Date | null;
}

const SELECT_ACCOUNT = `select a.*, u.email from openbuy_account a join "user" u on u.id = a.user_id`;

function toAccount(row: AccountRow): Account {
  return {
    id: row.id,
    userId: row.user_id,
    email: row.email,
    createdAt: row.created_at.toISOString(),
    keyHint: row.api_key_hint,
    profile: { ...(row.store_name ? { storeName: row.store_name } : {}), ...(row.city ? { city: row.city } : {}) },
    review: row.review_mode,
    ...(row.review_policy ? { reviewPolicy: row.review_policy } : {}),
    policy: row.policy,
    connection: {
      ...(row.policy_read_at ? { lastPolicyReadAt: row.policy_read_at.toISOString() } : {}),
      ...(row.event_at ? { lastEventAt: row.event_at.toISOString() } : {}),
    },
  };
}

const first = async (text: string, params: unknown[]) => {
  const [row] = await sql<AccountRow>(text, params);
  return row ? toAccount(row) : undefined;
};

/** The user's account, created the first time they open the dashboard. */
export async function accountForUser(userId: string): Promise<Account> {
  const existing = await first(`${SELECT_ACCOUNT} where a.user_id = $1`, [userId]);
  if (existing) return existing;
  await sql(`insert into openbuy_account (id, user_id) values ($1, $2) on conflict (user_id) do nothing`, [
    `acct_${randomUUID().replaceAll('-', '').slice(0, 16)}`,
    userId,
  ]);
  const account = await first(`${SELECT_ACCOUNT} where a.user_id = $1`, [userId]);
  if (!account) throw new Error('The account could not be created');
  return account;
}

/**
 * True when a request that changes something comes from this site. The
 * session cookie is SameSite=Lax, so a cross-site form cannot send it anyway;
 * this is a second check. Reads always pass.
 */
function sameOrigin(request: Request): boolean {
  if (request.method === 'GET' || request.method === 'HEAD') return true;
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** The signed-in user's session (dashboard), from the cookie. Undefined for a cross-site write. */
export async function sessionOf(request: Request) {
  if (!sameOrigin(request)) return undefined;
  return (await auth.api.getSession({ headers: request.headers })) ?? undefined;
}

/** The signed-in user's account (dashboard), from the session cookie. */
export async function accountFromSession(request: Request): Promise<Account | undefined> {
  const session = await sessionOf(request);
  return session ? accountForUser(session.user.id) : undefined;
}

const hashKey = (key: string) => createHash('sha256').update(key).digest('hex');

/** The account a request's `Authorization: Bearer <api key>` belongs to (the store's SDK). */
export async function accountFromApiKey(request: Request): Promise<Account | undefined> {
  const key = /^Bearer (\S+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  return key ? first(`${SELECT_ACCOUNT} where a.api_key_hash = $1`, [hashKey(key)]) : undefined;
}

/**
 * A new API key for the account, replacing the old one, which stops working
 * at once. Only its hash is stored: the key is returned here and never again.
 */
export async function createApiKey(accountId: string): Promise<string> {
  const key = `ob_live_${randomBytes(24).toString('base64url')}`;
  await sql(`update openbuy_account set api_key_hash = $2, api_key_hint = $3 where id = $1`, [accountId, hashKey(key), key.slice(-4)]);
  return key;
}

/** Save settings from the dashboard. Only the fields given change; null clears one. */
export async function updateAccount(
  accountId: string,
  patch: { storeName?: string | null; city?: string | null; review?: ReviewMode; reviewPolicy?: string | null; policy?: PolicyInput },
): Promise<Account | undefined> {
  const columns = {
    store_name: patch.storeName,
    city: patch.city,
    review_mode: patch.review,
    review_policy: patch.reviewPolicy,
    policy: patch.policy === undefined ? undefined : JSON.stringify(patch.policy),
  };
  const set = Object.entries(columns).filter(([, value]) => value !== undefined);
  if (set.length > 0) {
    await sql(`update openbuy_account set ${set.map(([column], i) => `${column} = $${i + 2}`).join(', ')} where id = $1`, [
      accountId,
      ...set.map(([, value]) => value),
    ]);
  }
  return first(`${SELECT_ACCOUNT} where a.id = $1`, [accountId]);
}

/** The SDK read the guardrails: Settings shows the store as connected. */
export async function markPolicyRead(accountId: string): Promise<void> {
  await sql(`update openbuy_account set policy_read_at = now() where id = $1`, [accountId]);
}

/** One reported event, with its row id: the live feed resumes after the last id it sent. */
export interface StoredEvent {
  id: number;
  event: AccountEvent;
}

/** Events kept per account; older ones are deleted. */
const MAX_EVENTS = 10_000;

export async function addEvent(accountId: string, event: AccountEvent): Promise<void> {
  const [saved] = await sql<{ id: string }>(
    `with saved as (insert into openbuy_event (account_id, type, attempt_id, payload) values ($1, $2, $3, $4) returning id),
     touched as (update openbuy_account set event_at = now() where id = $1)
     select id from saved`,
    [accountId, event.type, event.attemptId, JSON.stringify(event)],
  );
  // Now and then, drop what is past the limit, so one account cannot fill the database.
  if (saved && Number(saved.id) % 100 === 0) {
    await sql(
      `delete from openbuy_event where account_id = $1
       and id < (select id from openbuy_event where account_id = $1 order by id desc offset $2 limit 1)`,
      [accountId, MAX_EVENTS],
    );
  }
}

const toStored = (rows: { id: string; payload: AccountEvent }[]): StoredEvent[] => rows.map((row) => ({ id: Number(row.id), event: row.payload }));

/** The latest events, newest first. */
export async function listEvents(accountId: string, limit = 100): Promise<StoredEvent[]> {
  return toStored(await sql(`select id, payload from openbuy_event where account_id = $1 order by id desc limit $2`, [accountId, limit]));
}

/** Events after a row id, oldest first. */
export async function eventsAfter(accountId: string, afterId: number): Promise<StoredEvent[]> {
  return toStored(
    await sql(`select id, payload from openbuy_event where account_id = $1 and id > $2 order by id limit 200`, [accountId, afterId]),
  );
}

/** Every event of these attempts, oldest first: a decision and the person's answers to it. */
export async function eventsOfAttempts(accountId: string, attemptIds: string[]): Promise<StoredEvent[]> {
  if (attemptIds.length === 0) return [];
  return toStored(
    await sql(`select id, payload from openbuy_event where account_id = $1 and attempt_id = any($2) order by id`, [accountId, attemptIds]),
  );
}

/**
 * Count one request against a limit, e.g. 120 reviews a minute per account.
 * True when the limit is passed. In the database, so it holds across
 * server instances.
 */
export async function overLimit(key: string, max: number, windowSeconds: number): Promise<boolean> {
  const [row] = await sql<{ count: number }>(
    `insert into openbuy_rate_limit as r (key, window_start, count) values ($1, now(), 1)
     on conflict (key) do update set
       count = case when r.window_start <= now() - make_interval(secs => $2) then 1 else r.count + 1 end,
       window_start = case when r.window_start <= now() - make_interval(secs => $2) then now() else r.window_start end
     returning count`,
    [key, windowSeconds],
  );
  return (row?.count ?? 0) > max;
}

export const tooManyRequests = (windowSeconds: number) =>
  Response.json(
    { error: { code: 'rate_limited', message: 'Too many requests. Slow down and try again.' } },
    { status: 429, headers: { 'Retry-After': String(windowSeconds) } },
  );

/** JSON error in one shape for every platform route. */
export const errorResponse = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status });

export const unauthorized = () => errorResponse(401, 'invalid_api_key', 'Send your account API key as Authorization: Bearer <key>');

export const signedOut = () => errorResponse(401, 'signed_out', 'Log in to the dashboard first');
