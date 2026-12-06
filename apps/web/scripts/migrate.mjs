// Create or update the database tables: Better Auth's first, then the
// platform's (db/schema.sql). Safe to run again. Reads DATABASE_URL, from
// .env.local when it exists: `npm run db:migrate`.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL is not set. Add it to apps/web/.env.local (see .env.example).');
  process.exit(1);
}

execFileSync('npx', ['auth', 'migrate', '--config', 'src/lib/auth.ts', '--yes'], { stdio: 'inherit' });

const client = new pg.Client({ connectionString });
await client.connect();
try {
  await client.query(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  console.log('Platform tables are up to date.');
} finally {
  await client.end();
}
