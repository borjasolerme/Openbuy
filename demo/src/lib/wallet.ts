/**
 * The agent's wallet: how much the person lets it spend, and what it bought.
 * One per chat session, in server memory (the demo has no database). The
 * agent checks it before every purchase; the stores' guardrails still decide
 * on top of it, as they would for a real agent.
 */
export interface WalletEntry {
  attemptId?: string;
  approvalId?: string;
  shopId: string;
  shop: string;
  item: string;
  amount: number;
  /** paid: money moved. pending: waiting for the person's OK, reserved. released: declined or expired. */
  status: 'paid' | 'pending' | 'released';
  provider?: string;
  /** The order reference the person can quote to the store, once paid. */
  reference?: string;
  /** Where the person can open the receipt, once paid. */
  receiptUrl?: string;
  at: string;
}

export interface Wallet {
  /** In cents (EUR). */
  budget: number;
  entries: WalletEntry[];
}

export const DEFAULT_BUDGET = 100_000; // €1,000

const globalForWallets = globalThis as typeof globalThis & { openbuyWallets?: Map<string, Wallet> };
const wallets = (globalForWallets.openbuyWallets ??= new Map());

export function walletFor(sessionId: string): Wallet {
  let wallet = wallets.get(sessionId);
  if (!wallet) {
    wallet = { budget: DEFAULT_BUDGET, entries: [] };
    wallets.set(sessionId, wallet);
  }
  return wallet;
}

export function resetWallet(sessionId: string): Wallet {
  wallets.delete(sessionId);
  return walletFor(sessionId);
}

const sum = (entries: WalletEntry[], status: WalletEntry['status']) =>
  entries.filter((e) => e.status === status).reduce((total, e) => total + e.amount, 0);

/** What the agent and the page show: amounts in cents and in euros. */
export function walletSummary(wallet: Wallet) {
  const spent = sum(wallet.entries, 'paid');
  const reserved = sum(wallet.entries, 'pending');
  const available = wallet.budget - spent - reserved;
  const euros = (cents: number) => Math.round(cents) / 100;
  return {
    currency: 'EUR',
    budget_eur: euros(wallet.budget),
    spent_eur: euros(spent),
    reserved_eur: euros(reserved),
    available_eur: euros(available),
    available_cents: available,
    purchases: wallet.entries.map((e) => ({ ...e, amount_eur: euros(e.amount) })),
  };
}
