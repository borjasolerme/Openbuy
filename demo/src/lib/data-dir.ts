import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Where the demo keeps its files (accounts, the agent's memory). On Vercel a
 * function can only write to the temp folder, which is emptied whenever the
 * function restarts: fine for a demo, not for real data.
 */
export const DATA_DIR = process.env.VERCEL ? join(tmpdir(), 'openbuy') : join(process.cwd(), '.data');

mkdirSync(DATA_DIR, { recursive: true });
