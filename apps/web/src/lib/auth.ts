import { betterAuth } from 'better-auth';
import { nextCookies } from 'better-auth/next-js';
import { haveIBeenPwned } from 'better-auth/plugins';
import { pool } from './db';
import { MIN_PASSWORD_LENGTH } from './password';

/**
 * Sign-up and login (Better Auth), with users and sessions in Postgres.
 *
 * - Passwords: hashed with scrypt; at least 8 characters, and refused when
 *   they appear in a known breach (Have I Been Pwned, which only ever gets
 *   the first 5 characters of the password's SHA-1 hash).
 * - Sessions: an httpOnly, SameSite=Lax cookie, Secure on Vercel; 7 days,
 *   extended once a day while used. Sign-in checks the request's Origin.
 * - Rate limits, per IP and kept in the database so they hold across server
 *   instances: 5 sign-ins a minute, 5 sign-ups an hour.
 *
 * Needs BETTER_AUTH_SECRET, and BETTER_AUTH_URL in production. On a Vercel
 * preview the deployment's own URLs are used.
 */
const https = (host: string | undefined) => (host ? `https://${host}` : undefined);
const vercelOrigins = [process.env.VERCEL_BRANCH_URL, process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
  .map(https)
  .filter((origin): origin is string => Boolean(origin));
const onVercel = Boolean(process.env.VERCEL);

export const auth = betterAuth({
  database: pool,
  baseURL: process.env.BETTER_AUTH_URL ?? https(process.env.VERCEL_BRANCH_URL ?? process.env.VERCEL_URL),
  trustedOrigins: vercelOrigins,
  emailAndPassword: {
    enabled: true,
    minPasswordLength: MIN_PASSWORD_LENGTH,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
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
      '/sign-up/email': { window: 60 * 60, max: 5 },
    },
  },
  advanced: {
    useSecureCookies: onVercel,
    // Vercel sets x-real-ip to the client's address and overwrites what a client sends.
    ipAddress: { ipAddressHeaders: onVercel ? ['x-real-ip'] : ['x-forwarded-for'] },
  },
  plugins: [
    haveIBeenPwned({ customPasswordCompromisedMessage: 'This password appeared in a data breach. Choose a different one.' }),
    nextCookies(), // last
  ],
});

export type Session = typeof auth.$Infer.Session;
