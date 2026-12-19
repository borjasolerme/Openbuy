/**
 * Transactional email: email verification and password reset.
 *
 * One provider sends each email, chosen by MAILER_PROVIDER:
 * - `resend` (default): Resend (https://resend.com/docs/api-reference/emails/send-email).
 *   Needs RESEND_API_KEY.
 * - `cloudflare`: Cloudflare Email Sending's REST API
 *   (https://developers.cloudflare.com/email-service/api/send-emails/rest-api/).
 *   Needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_EMAIL_API_TOKEN (a token with
 *   "Email Sending Write").
 * EMAIL_FROM must be on a domain the chosen provider has verified (default
 * "Openbuy <no-reply@openbuy.dev>"). A failed send throws; it never retries
 * with the other provider, so nobody gets the same email twice.
 *
 * Daily limit: the Cloudflare account and its free quota are shared with
 * other apps, so Openbuy sends at most CLOUDFLARE_DAILY_LIMIT emails a day
 * (UTC) through it. Each Cloudflare email first reserves one of them with the
 * caller's `reserve` (a database counter, then the account's shared ledger:
 * see auth.ts and reserveOnLedger). Over the limit, or when the reservation
 * can't be made, the email goes through Resend instead, before Cloudflare is
 * called, so it is still sent only once.
 *
 * Without credentials in development, the email is printed to the server
 * console instead, so sign-up works locally. In production it is an error.
 *
 * Relative imports only, and no TypeScript-only syntax: the migration script
 * loads auth.ts, which imports this, and the tests run it with plain Node.
 */

const DEFAULT_FROM = 'Openbuy <no-reply@openbuy.dev>';
const TIMEOUT_MS = 10_000;
/** Openbuy's share of the Cloudflare account's daily quota. */
export const CLOUDFLARE_DAILY_LIMIT = 20;

/** Reserves one of today's `limit` Cloudflare sends. True when it got one. */
export type ReserveSend = (limit: number) => Promise<boolean>;

export type SentBy = 'resend' | 'cloudflare' | 'console';

export interface Email {
  to: string;
  subject: string;
  /** Plain text. The HTML version is built from it. */
  text: string;
  /** One button in the HTML version. */
  action?: { label: string; url: string };
}

type Env = Record<string, string | undefined>;

export type Mailer =
  | { provider: 'resend'; apiKey: string; from: string }
  | { provider: 'cloudflare'; accountId: string; apiToken: string; from: string }
  /** No credentials outside production: print instead of sending. */
  | { provider: 'console'; missing: string };

export const verificationEmail = (to: string, url: string): Email => ({
  to,
  subject: 'Confirm your email for Openbuy',
  text: `Confirm that ${to} is yours to finish creating your Openbuy account.\n\nThe link works for 1 hour. If you didn't sign up, ignore this email.`,
  action: { label: 'Confirm my email', url },
});

export const passwordResetEmail = (to: string, url: string): Email => ({
  to,
  subject: 'Reset your Openbuy password',
  text: `Someone asked to reset the password of your Openbuy account (${to}).\n\nThe link works once, for 1 hour. If it wasn't you, ignore this email: your password stays the same.`,
  action: { label: 'Choose a new password', url },
});

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function html({ text, action }: Email): string {
  const paragraphs = text
    .split('\n\n')
    .map((p) => `<p style="margin:0 0 16px">${escapeHtml(p).replaceAll('\n', '<br>')}</p>`)
    .join('');
  const button = action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(action.url)}" style="background:#0a0a0a;color:#fdfdfc;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:600">${escapeHtml(action.label)}</a></p>`
    : '';
  return `<!doctype html><html><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:15px;line-height:1.5;color:#0a0a0a;max-width:520px;margin:0 auto;padding:24px">${paragraphs}${button}<p style="margin:32px 0 0;color:#7d8187;font-size:13px">Openbuy · openbuy.dev</p></body></html>`;
}

export const plainText = ({ text, action }: Email) => (action ? `${text}\n\n${action.label}: ${action.url}` : text);

/** Resend, or the console in development without its key. */
function resendMailer(env: Env, from: string): Exclude<Mailer, { provider: 'cloudflare' }> {
  const apiKey = env.RESEND_API_KEY?.trim();
  if (apiKey) return { provider: 'resend', apiKey, from };
  if (env.NODE_ENV === 'production') throw new Error('RESEND_API_KEY is not set: email cannot be sent');
  return { provider: 'console', missing: 'RESEND_API_KEY' };
}

/** Which provider sends, from the environment. Throws on a setup that can't be right. */
export function mailer(env: Env = process.env): Mailer {
  const provider = (env.MAILER_PROVIDER?.trim() || 'resend').toLowerCase();
  const from = env.EMAIL_FROM?.trim() || DEFAULT_FROM;

  if (provider === 'resend') return resendMailer(env, from);

  if (provider === 'cloudflare') {
    const accountId = env.CLOUDFLARE_ACCOUNT_ID?.trim();
    const apiToken = env.CLOUDFLARE_EMAIL_API_TOKEN?.trim();
    if (accountId && apiToken) return { provider, accountId, apiToken, from };
    // One of the two set means a half-finished setup: say so even in development.
    if (env.NODE_ENV === 'production' || accountId || apiToken) {
      const missing = [!accountId && 'CLOUDFLARE_ACCOUNT_ID', !apiToken && 'CLOUDFLARE_EMAIL_API_TOKEN'].filter(Boolean);
      throw new Error(`${missing.join(' and ')} not set: email cannot be sent through Cloudflare`);
    }
    return { provider: 'console', missing: 'CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_EMAIL_API_TOKEN' };
  }

  throw new Error(`MAILER_PROVIDER must be "resend" or "cloudflare", not "${provider}"`);
}

/** "Name <address>" or "address" → Cloudflare's { address, name }. */
export function parseFrom(from: string): { address: string; name?: string } {
  const match = /^\s*(.*?)\s*<([^<>\s]+)>\s*$/.exec(from);
  if (!match) return { address: from.trim() };
  const name = match[1].replace(/^"(.*)"$/, '$1');
  return name ? { address: match[2], name } : { address: match[2] };
}

async function post(provider: string, url: string, token: string, body: unknown): Promise<Response> {
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (cause) {
    throw new Error(`${provider} could not be reached to send the email`, { cause });
  }
}

/** Cloudflare's error codes (e.g. 10204, sender not configured), never the messages: they may echo addresses. */
async function cloudflareErrorCodes(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { errors?: { code?: unknown }[] };
    const codes = (body.errors ?? []).map((e) => e.code).filter((c) => typeof c === 'number');
    return codes.length ? `, code ${codes.join(', ')}` : '';
  } catch {
    return '';
  }
}

async function sendWithResend(email: Email, m: Extract<Mailer, { provider: 'resend' }>) {
  const response = await post('Resend', 'https://api.resend.com/emails', m.apiKey, {
    from: m.from,
    to: [email.to],
    subject: email.subject,
    text: plainText(email),
    html: html(email),
  });
  // The response body may echo the recipient: log the status only.
  if (!response.ok) throw new Error(`Resend refused the email (HTTP ${response.status})`);
}

async function sendWithCloudflare(email: Email, m: Extract<Mailer, { provider: 'cloudflare' }>) {
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(m.accountId)}/email/sending/send`;
  const response = await post('Cloudflare', url, m.apiToken, {
    from: parseFrom(m.from),
    to: email.to,
    subject: email.subject,
    text: plainText(email),
    html: html(email),
  });
  if (!response.ok) {
    throw new Error(`Cloudflare refused the email (HTTP ${response.status}${await cloudflareErrorCodes(response)})`);
  }
  const body = (await response.json().catch(() => null)) as {
    success?: boolean;
    result?: { permanent_bounces?: string[]; suppressed_recipients?: string[] };
  } | null;
  if (body?.success !== true) throw new Error('Cloudflare did not accept the email');
  const result = body.result ?? {};
  // Accepted, but not going out: the address bounced before or is suppressed.
  if (result.permanent_bounces?.length || result.suppressed_recipients?.length) {
    throw new Error('Cloudflare will not deliver to this address (bounced or suppressed)');
  }
}

/** Longest wait for the shared ledger before the email goes through Resend. */
const LEDGER_TIMEOUT_MS = 3_000;

/**
 * One email from the Cloudflare account's shared monthly quota, kept by the
 * tfai-mail-quota worker that every app on the account reserves from
 * (MAIL_QUOTA_URL, MAIL_QUOTA_TOKEN). True only on HTTP 200 with
 * `reserved: true`; anything else, including no answer within 3 s or no
 * configuration, is false. A reservation is never retried or given back.
 */
export async function reserveOnLedger(env: Env = process.env): Promise<boolean> {
  const url = env.MAIL_QUOTA_URL?.trim().replace(/\/+$/, '');
  const token = env.MAIL_QUOTA_TOKEN?.trim();
  if (!url || !token) return false;
  try {
    const response = await fetch(`${url}/reserve`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ app: 'openbuy' }),
      signal: AbortSignal.timeout(LEDGER_TIMEOUT_MS),
    });
    if (response.status !== 200) return false;
    const body = (await response.json()) as { reserved?: unknown } | null;
    return body?.reserved === true;
  } catch {
    return false;
  }
}

/** Today's Cloudflare send, if one is left; false when the counter can't be reached. */
async function reserved(reserve: ReserveSend | undefined): Promise<boolean> {
  if (!reserve) return false;
  try {
    return await reserve(CLOUDFLARE_DAILY_LIMIT);
  } catch (error) {
    console.warn(`[email] Cloudflare daily count unavailable: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
}

/** Sends one email and says which provider took it. */
export async function sendEmail(email: Email, reserve?: ReserveSend): Promise<SentBy> {
  const m = mailer();
  if (m.provider === 'cloudflare') {
    if (await reserved(reserve)) {
      await sendWithCloudflare(email, m);
      console.info('[email] sent through cloudflare');
      return 'cloudflare';
    }
    console.info(`[email] over the Cloudflare daily limit (${CLOUDFLARE_DAILY_LIMIT}) or count unknown: using Resend`);
    return sendDefault(email, resendMailer(process.env, m.from));
  }
  return sendDefault(email, m);
}

async function sendDefault(email: Email, m: Exclude<Mailer, { provider: 'cloudflare' }>): Promise<SentBy> {
  if (m.provider === 'console') {
    console.info(`[email, not sent: no ${m.missing}] to ${email.to}: ${email.subject}\n${plainText(email)}`);
    return 'console';
  }
  await sendWithResend(email, m);
  console.info('[email] sent through resend');
  return 'resend';
}
