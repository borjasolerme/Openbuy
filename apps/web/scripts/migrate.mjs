// Create or update the database: Better Auth's tables first, then the
// platform's tables, the app's role and its rights (db/schema.sql). Safe to
// run again. Runs as the owner: DATABASE_URL_UNPOOLED, else DATABASE_URL,
// from .env.local when it exists. `npm run db:migrate`.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set. Add it to apps/web/.env.local (see .env.example).');
  process.exit(1);
}
// TLS with the certificate checked, as in src/lib/db.ts.
const owner = url.replace(/([?&])sslmode=(?:prefer|require|verify-ca)\b/, '$1sslmode=verify-full');

// Better Auth's CLI loads src/lib/auth.ts, whose pool must use the owner, not the app role.
execFileSync('npx', ['auth', 'migrate', '--config', 'src/lib/auth.ts', '--yes'], {
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: owner, DATABASE_URL_APP: '' },
});

const client = new pg.Client({ connectionString: owner });
await client.connect();
try {
  await client.query(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  console.log('Platform tables, app role and rights are up to date.');
} finally {
  await client.end();
}
