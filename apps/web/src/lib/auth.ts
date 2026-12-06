import { betterAuth } from 'better-auth';
import { nextCookies } from 'better-auth/next-js';
import { pool } from './db';
import { MIN_PASSWORD_LENGTH } from './password';

/**
 * Sign-up and login (Better Auth), with users and sessions in Postgres. The
 * session is an httpOnly cookie; API routes read it with `auth.api.getSession`.
 *
 * Needs BETTER_AUTH_SECRET, and BETTER_AUTH_URL in production. On a Vercel
 * preview the deployment's own URLs are used.
 */
const https = (host: string | undefined) => (host ? `https://${host}` : undefined);
const vercelOrigins = [process.env.VERCEL_BRANCH_URL, process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]
  .map(https)
  .filter((origin): origin is string => Boolean(origin));

export const auth = betterAuth({
  database: pool,
  baseURL: process.env.BETTER_AUTH_URL ?? https(process.env.VERCEL_BRANCH_URL ?? process.env.VERCEL_URL),
  trustedOrigins: vercelOrigins,
  emailAndPassword: { enabled: true, minPasswordLength: MIN_PASSWORD_LENGTH },
  // In the database, so the limit holds across server instances.
  rateLimit: { storage: 'database' },
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
