import { attachDatabasePool } from '@vercel/functions';
import { Pool, type QueryResultRow } from 'pg';

/**
 * The Postgres database (Neon), shared by Better Auth and the platform's own
 * tables. One pool per server instance. On Vercel, `attachDatabasePool`
 * closes idle connections before the function is suspended.
 *
 * The app connects as `openbuy_app` (DATABASE_URL_APP), a role that can read
 * and write rows but not change the schema; see db/schema.sql. Without it,
 * DATABASE_URL. The connection is TLS, with the certificate verified.
 *
 * The pool connects on its first query, so the app builds without
 * DATABASE_URL. Relative imports only in this file and in auth.ts: the
 * migration script loads them outside Next.js.
 */
const globalForDb = globalThis as typeof globalThis & { openbuyPool?: Pool };

/** TLS with the server's certificate and host name checked, whatever `sslmode` the URL asks for. */
export const strictTls = (url: string) => url.replace(/([?&])sslmode=(?:prefer|require|verify-ca)\b/, '$1sslmode=verify-full');

const connectionString = () => {
  const url = process.env.DATABASE_URL_APP || process.env.DATABASE_URL;
  return url ? strictTls(url) : undefined;
};

function createPool(): Pool {
  const pool = new Pool({ connectionString: connectionString(), max: 5, idleTimeoutMillis: 5_000, connectionTimeoutMillis: 5_000 });
  attachDatabasePool(pool);
  return pool;
}

export const pool: Pool = (globalForDb.openbuyPool ??= createPool());

/** Run one parameterized statement and return its rows. */
export async function sql<Row extends QueryResultRow>(text: string, params: unknown[] = []): Promise<Row[]> {
  if (!connectionString()) throw new Error('DATABASE_URL is not set. See .env.example.');
  return (await pool.query<Row>(text, params)).rows;
}
