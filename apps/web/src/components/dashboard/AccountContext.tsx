'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Text } from '@/components/ui';
import type { StoreProfile } from '@/lib/platform';

export interface AccountInfo {
  accountId: string;
  /** Last 4 characters of the active API key. Null until one is created. */
  keyHint: string | null;
  /** The full key, only right after it was created in this page: Openbuy keeps its hash, never the key. */
  newKey: string | null;
  /** Store name and location, from Settings. */
  profile: StoreProfile;
  /** Headers for the platform API. The session cookie goes with every request. */
  headers: Record<string, string>;
  /** After Settings saves the profile or a new key is created. */
  update(patch: Partial<Pick<AccountInfo, 'keyHint' | 'newKey' | 'profile'>>): void;
}

const HEADERS = { 'content-type': 'application/json' };

const AccountContext = createContext<AccountInfo | null>(null);

/** The signed-in user's Openbuy account. Only use inside `AccountProvider`. */
export function useAccount(): AccountInfo {
  const account = useContext(AccountContext);
  if (!account) throw new Error('useAccount must be used inside <AccountProvider>');
  return account;
}

type Loaded = Pick<AccountInfo, 'accountId' | 'keyHint' | 'newKey' | 'profile'>;

/** Loads the signed-in user's account (created the first time). */
export function AccountProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const router = useRouter();

  useEffect(() => {
    void fetch('/api/v1/account', { cache: 'no-store' })
      .then(async (response) => {
        if (response.status === 401) return router.replace('/login?next=/dashboard'); // the session ended
        if (!response.ok) throw new Error(String(response.status));
        const { id, keyHint, profile } = (await response.json()) as { id: string; keyHint: string | null; profile: StoreProfile };
        setAccount({ accountId: id, keyHint, newKey: null, profile });
      })
      .catch(() => setFailed(true));
  }, [router]);

  const update = useCallback(
    (patch: Partial<Loaded>) => setAccount((current) => (current ? { ...current, ...patch } : current)),
    [],
  );
  const value = useMemo(() => (account ? { ...account, headers: HEADERS, update } : null), [account, update]);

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
