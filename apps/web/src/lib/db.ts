import { attachDatabasePool } from '@vercel/functions';
import { Pool, type QueryResultRow } from 'pg';

/**
 * The Postgres database (Neon), shared by Better Auth and the platform's own
 * tables. One pool per server instance. On Vercel, `attachDatabasePool`
 * closes idle connections before the function is suspended.
 *
 * The pool connects on its first query, so the app builds without
 * DATABASE_URL. Relative imports only in this file and in auth.ts: the
 * migration script loads them outside Next.js.
 */
const globalForDb = globalThis as typeof globalThis & { openbuyPool?: Pool };

function createPool(): Pool {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 5_000 });
  attachDatabasePool(pool);
  return pool;
}

export const pool: Pool = (globalForDb.openbuyPool ??= createPool());

/** Run one parameterized statement and return its rows. */
export async function sql<Row extends QueryResultRow>(text: string, params: unknown[] = []): Promise<Row[]> {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set. See .env.example.');
  return (await pool.query<Row>(text, params)).rows;
}
