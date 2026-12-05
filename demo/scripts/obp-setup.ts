/**
 * Sets up the Open Bank Project sandbox for the bank store:
 *   1. logs in with your OBP user (Direct Login),
 *   2. creates a demo bank you own (or uses OBP_BANK_ID if set),
 *   3. opens two accounts: the shopper's (who the agent buys for) and the store's,
 *   4. puts €10,000 in the shopper's account,
 *   5. writes OBP_BANK_ID, OBP_SHOPPER_ACCOUNT_ID and OBP_STORE_ACCOUNT_ID into demo/.env.local,
 *   6. checks it all with a €1 payment.
 *
 * Run: npm run obp:setup -w demo   (safe to run again: it reuses what exists)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createObpClient, obpConfigFromEnv, ObpError, sandboxTransfer, type ObpClient } from '../src/lib/payments/obp-client.ts';

const ENV_FILE = new URL('../.env.local', import.meta.url);
const STARTING_BALANCE_CENTS = 1_000_000;

const config = obpConfigFromEnv();
if (typeof config === 'string') {
  console.error(config);
  process.exit(1);
}
const obp = createObpClient(config);
const suffix = () => Math.random().toString(36).slice(2, 8);
const status = async (promise: Promise<unknown>) =>
  promise.then(
    () => 200,
    (error: unknown) => (error instanceof ObpError ? error.status : 0),
  );

/** Write values into demo/.env.local, replacing the lines that are there. */
function saveEnv(values: Record<string, string>): void {
  let env = readFileSync(ENV_FILE, 'utf8');
  for (const [name, value] of Object.entries(values)) {
    const line = `${name}=${value}`;
    env = new RegExp(`^${name}=.*$`, 'm').test(env) ? env.replace(new RegExp(`^${name}=.*$`, 'm'), line) : `${env.trimEnd()}\n${line}\n`;
  }
  writeFileSync(ENV_FILE, env);
}

const user = await obp.call<{ user_id: string; username: string }>('GET', 'v7.0.0/users/current');
console.log(`✓ Logged in to ${config.host} as ${user.username}`);

// --- 2. The bank ------------------------------------------------------------
let bankId = process.env.OBP_BANK_ID ?? '';
let ownBank = false;
if (bankId && (await status(obp.call('GET', `v6.0.0/banks/${bankId}`))) === 200) {
  ownBank = true; // created by an earlier run
  console.log(`✓ Using bank ${bankId}`);
} else {
  bankId = `obuy.${suffix()}`; // OBP bank ids are short (16 characters at most)
  try {
    await obp.call('POST', 'v6.0.0/banks', {
      bank_id: bankId,
      bank_code: 'OBUY',
      full_name: 'Openbuy demo bank',
      logo: 'https://openbuy.dev/icon.svg',
      website: 'https://openbuy.dev',
      bank_routings: [{ scheme: 'OBP', address: bankId }],
    });
    ownBank = true;
    console.log(`✓ Created bank ${bankId}`);
  } catch (error) {
    const banks = await obp.call<{ banks: { id?: string; bank_id?: string }[] }>('GET', 'v6.0.0/banks');
    const fallback = banks.banks[0];
    bankId = fallback?.bank_id ?? fallback?.id ?? '';
    if (!bankId) throw error;
    console.warn(`! Could not create a bank (${(error as Error).message}). Using the sandbox bank ${bankId}.`);
  }
}

saveEnv({ OBP_BANK_ID: bankId }); // saved at once, so a later failure doesn't create a second bank

/** Give yourself a role at the bank. Works at a bank you created (you are its admin). */
async function grant(role: string) {
  try {
    await obp.call('POST', `v7.0.0/users/${user.user_id}/entitlements`, { bank_id: bankId, role_name: role });
  } catch (error) {
    // "already has the role" is fine; anything else shows up in the next call.
    if (!(error instanceof ObpError) || error.status >= 500) throw error;
  }
}

// --- 3. The accounts --------------------------------------------------------
async function openAccount(client: ObpClient, envName: string, label: string): Promise<string> {
  const existing = process.env[envName];
  if (existing && (await status(client.call('GET', `v6.0.0/my/banks/${bankId}/accounts/${existing}/account`))) === 200) {
    console.log(`✓ ${label}: ${existing} (already there)`);
    return existing;
  }
  const accountId = `openbuy-${label.split(' ')[0]!.toLowerCase()}-${suffix()}`;
  const body = { user_id: user.user_id, label, product_code: 'OPENBUY_DEMO', balance: { currency: 'EUR', amount: '0' }, branch_id: '', account_routings: [] };
  if (ownBank) {
    await grant('CanCreateAccount');
    await client.call('PUT', `v7.0.0/banks/${bankId}/accounts/${accountId}`, body);
  } else {
    // At someone else's bank: v5.0.0 lets a user open an account for themselves.
    await client.call('PUT', `v5.0.0/banks/${bankId}/accounts/${accountId}`, body);
  }
  console.log(`✓ ${label}: ${accountId}`);
  return accountId;
}

const shopperAccountId = await openAccount(obp, 'OBP_SHOPPER_ACCOUNT_ID', 'Shopper account');
const storeAccountId = await openAccount(obp, 'OBP_STORE_ACCOUNT_ID', 'Store account');
saveEnv({ OBP_SHOPPER_ACCOUNT_ID: shopperAccountId, OBP_STORE_ACCOUNT_ID: storeAccountId });
console.log('✓ Saved OBP_BANK_ID, OBP_SHOPPER_ACCOUNT_ID and OBP_STORE_ACCOUNT_ID to demo/.env.local');

// --- 4. Money for the shopper -----------------------------------------------
type CoreAccount = { balance?: { amount: string; currency: string } };
const balanceOf = async (accountId: string) =>
  Number((await obp.call<CoreAccount>('GET', `v6.0.0/my/banks/${bankId}/accounts/${accountId}/account`)).balance?.amount ?? 0);

if ((await balanceOf(shopperAccountId)) < 1_000) {
  if (ownBank) {
    // New accounts must start at zero, so the bank books a deposit: a historical
    // transaction from a treasury account of its own (which may go negative).
    const treasuryId = await openAccount(obp, 'OBP_TREASURY_ACCOUNT_ID', 'Treasury account');
    saveEnv({ OBP_TREASURY_ACCOUNT_ID: treasuryId });
    await grant('CanCreateHistoricalTransactionAtBank');
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    await obp.call('POST', `v4.0.0/banks/${bankId}/management/historical/transactions`, {
      from_account_id: treasuryId,
      to_account_id: shopperAccountId,
      value: { currency: 'EUR', amount: (STARTING_BALANCE_CENTS / 100).toFixed(2) },
      description: 'Openbuy demo: starting balance',
      posted: now,
      completed: now,
      type: 'SANDBOX_TAN',
      charge_policy: 'SHARED',
    });
    console.log(`✓ Deposited €${STARTING_BALANCE_CENTS / 100} in the shopper account`);
  } else {
    console.warn('! The shopper account is empty and this is not your bank, so it cannot be funded here.');
  }
}

// --- 5. Try a €1 payment ---------------------------------------------------
const test = await sandboxTransfer(obp, {
  bankId,
  fromAccountId: shopperAccountId,
  toAccountId: storeAccountId,
  cents: 100,
  description: 'Openbuy demo: setup check',
});
console.log(`✓ Test payment of €1: ${test.status} (${test.id})`);
console.log(`  Shopper balance: €${await balanceOf(shopperAccountId)} · Store balance: €${await balanceOf(storeAccountId)}`);
console.log('Restart `npm run dev` so the bank store picks up the new values.');
