'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Text } from '@/components/ui';
import { currentUser } from '@/lib/auth';

export interface AccountInfo {
  accountId: string;
  apiKey: string;
  /** Headers for the platform API: the account's key. */
  headers: Record<string, string>;
}

const AccountContext = createContext<AccountInfo | null>(null);

/** The signed-in user's Openbuy account. Only use inside `AccountProvider`. */
export function useAccount(): AccountInfo {
  const account = useContext(AccountContext);
  if (!account) throw new Error('useAccount must be used inside <AccountProvider>');
  return account;
}

/** Gets (or creates, the first time) the signed-in user's account and its API key. */
export function AccountProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<AccountInfo | null>(null);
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
        const { accountId, apiKey } = (await response.json()) as { accountId: string; apiKey: string };
        setAccount({ accountId, apiKey, headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' } });
      })
      .catch(() => setFailed(true));
  }, []);

  if (failed) return <Text tone="danger">Could not load your account. Reload the page to try again.</Text>;
  if (!account) {
    return (
      <Text size="sm" tone="tertiary">
        Loading your account…
      </Text>
    );
  }
  return <AccountContext.Provider value={account}>{children}</AccountContext.Provider>;
}
