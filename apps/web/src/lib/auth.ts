import { waitUntil } from '@vercel/functions';
import { betterAuth } from 'better-auth';
import { nextCookies } from 'better-auth/next-js';
import { haveIBeenPwned, twoFactor } from 'better-auth/plugins';
import { pool } from './db';
import { type Email, passwordResetEmail, type ReserveSend, reserveOnLedger, sendEmail, verificationEmail } from './email';
import { MIN_PASSWORD_LENGTH } from './password';

/**
 * Sign-up and login (Better Auth), with users and sessions in Postgres.
 *
 * - Email: a new account must confirm its address from a link (valid 1 hour)
 *   before it can log in. Sent through Resend or Cloudflare (lib/email.ts).
 * - Passwords: hashed with scrypt; 8 to 128 characters, and refused when they
 *   appear in a known breach (Have I Been Pwned, which only ever gets the
 *   first 5 characters of the password's SHA-1 hash). A forgotten password is
 *   reset from an emailed link (valid 1 hour, used once), which also ends
 *   every other session.
 * - Two-factor login (optional, in Settings): an authenticator app (TOTP) and
 *   10 backup codes, stored encrypted. No email codes: whoever reads the
 *   email can already reset the password, so they would not be a second
 *   factor. After 10 wrong codes the account is locked for 15 minutes.
 * - Sessions: an httpOnly, SameSite=Lax cookie, Secure on Vercel; 7 days,
 *   extended once a day while used. Sign-in checks the request's Origin.
 * - Rate limits per IP, kept in the database so they hold across server
 *   instances (see `rateLimit` below).
 *
 * Needs BETTER_AUTH_SECRET, and BETTER_AUTH_URL in production.
 */
const https = (host: string | undefined) => (host ? `https://${host}` : undefined);
const vercelOrigins = [process.env.VERCEL_BRANCH_URL, process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
  .map(https)
  .filter((origin): origin is string => Boolean(origin));
const onVercel = Boolean(process.env.VERCEL);
const ONE_HOUR = 60 * 60;

/**
 * One of Openbuy's Cloudflare sends today (UTC), counted in
 * openbuy_rate_limit, then one from the account's shared ledger. Atomic: the
 * row only grows while under the limit, so two servers can't both take the
 * last one.
 */
const reserveCloudflareSend: ReserveSend = async (limit) => {
  const key = `email:cloudflare:${new Date().toISOString().slice(0, 10)}`;
  const { rowCount } = await pool.query(
    `insert into openbuy_rate_limit as r (key, window_start, count) values ($1, now(), 1)
     on conflict (key) do update set count = r.count + 1 where r.count < $2
     returning count`,
    [key, limit],
  );
  return rowCount === 1 && (await reserveOnLedger());
};
const send = async (email: Email) => {
  await sendEmail(email, reserveCloudflareSend);
};

export const auth = betterAuth({
  appName: 'Openbuy',
  database: pool,
  baseURL: process.env.BETTER_AUTH_URL ?? https(process.env.VERCEL_BRANCH_URL ?? process.env.VERCEL_URL),
  trustedOrigins: vercelOrigins,
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: MIN_PASSWORD_LENGTH,
    maxPasswordLength: 128,
    resetPasswordTokenExpiresIn: ONE_HOUR,
    revokeSessionsOnPasswordReset: true,
    // Returned, not awaited: Better Auth hands it to `backgroundTasks`, so the
    // response time does not tell whether the address has an account.
    sendResetPassword: ({ user, url }) => send(passwordResetEmail(user.email, url)),
  },
  emailVerification: {
    sendOnSignUp: true,
    // An unverified account that tries to log in gets a fresh link.
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: ONE_HOUR,
    sendVerificationEmail: ({ user, url }) => send(verificationEmail(user.email, url)),
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: {
    enabled: true,
    storage: 'database',
    window: 60,
    max: 100,
    customRules: {
      '/sign-in/email': { window: 60, max: 5 },
      '/sign-up/email': { window: ONE_HOUR, max: 5 },
      '/request-password-reset': { window: ONE_HOUR, max: 5 },
      '/reset-password': { window: 60, max: 5 },
      '/send-verification-email': { window: ONE_HOUR, max: 5 },
      '/change-password': { window: 60, max: 5 },
      '/two-factor/*': { window: 60, max: 5 },
    },
  },
  advanced: {
    useSecureCookies: onVercel,
    // Vercel sets x-real-ip to the client's address and overwrites what a client sends.
    ipAddress: { ipAddressHeaders: onVercel ? ['x-real-ip'] : ['x-forwarded-for'] },
    // Emails are sent after the response; on Vercel the function stays up until they are.
    backgroundTasks: { handler: (task) => waitUntil(task) },
  },
  plugins: [
    haveIBeenPwned({ customPasswordCompromisedMessage: 'This password appeared in a data breach. Choose a different one.' }),
    twoFactor({
      issuer: 'Openbuy',
      backupCodeOptions: { amount: 10, storeBackupCodes: 'encrypted' },
      accountLockout: { enabled: true, maxFailedAttempts: 10, durationSeconds: 15 * 60 },
    }),
    nextCookies(), // last
  ],
});

export type Session = typeof auth.$Infer.Session;
