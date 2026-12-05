'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Text } from '@/components/ui';
import { currentUser } from '@/lib/auth';
import type { StoreProfile } from '@/lib/platform';

export interface AccountInfo {
  accountId: string;
  apiKey: string;
  /** Store name and location, from Settings. */
  profile: StoreProfile;
  /** Headers for the platform API: the account's key. */
  headers: Record<string, string>;
  /** After Settings saves the profile or rotates the key. */
  update(patch: Partial<Pick<AccountInfo, 'apiKey' | 'profile'>>): void;
}

const headersFor = (apiKey: string) => ({
  authorization: `Bearer ${apiKey}`,
  'content-type': 'application/json',
  // Tells the platform these reads are the dashboard, not the store's SDK.
  'x-openbuy-client': 'dashboard',
});

const AccountContext = createContext<AccountInfo | null>(null);

/** The signed-in user's Openbuy account. Only use inside `AccountProvider`. */
export function useAccount(): AccountInfo {
  const account = useContext(AccountContext);
  if (!account) throw new Error('useAccount must be used inside <AccountProvider>');
  return account;
}

/** Gets (or creates, the first time) the signed-in user's account and its API key. */
export function AccountProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Pick<AccountInfo, 'accountId' | 'apiKey' | 'profile'> | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const user = currentUser();
    if (!user) return; // the (app) layout sends signed-out visitors to /login
    void fetch('/api/v1/accounts', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: user.email }),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const { accountId, apiKey, profile } = (await response.json()) as { accountId: string; apiKey: string; profile?: StoreProfile };
        setAccount({ accountId, apiKey, profile: profile ?? {} });
      })
      .catch(() => setFailed(true));
  }, []);

  const update = useCallback(
    (patch: Partial<Pick<AccountInfo, 'apiKey' | 'profile'>>) => setAccount((current) => (current ? { ...current, ...patch } : current)),
    [],
  );
  const value = useMemo(() => (account ? { ...account, headers: headersFor(account.apiKey), update } : null), [account, update]);

  if (failed) return <Text tone="danger">Could not load your account. Reload the page to try again.</Text>;
  if (!value) {
    return (
      <Text size="sm" tone="tertiary">
        Loading your account…
      </Text>
    );
  }
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}
