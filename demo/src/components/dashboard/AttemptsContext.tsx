'use client';

import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { currentUser, type User } from '@/lib/auth';
import { STREAM_EVENT, type Attempt } from '@/lib/attempts';
import { cityByName } from '@/lib/cities';
import { storeForUser, type Store } from '@/lib/stores';
import { useAccount } from './AccountContext';

const KEEP = 500;

export type Connection = 'connecting' | 'live' | 'reconnecting';

export interface AttemptsState {
  store: Store | null;
  /** Newest first. Null until the first snapshot loads. */
  attempts: Attempt[] | null;
  connection: Connection;
}

const AttemptsContext = createContext<AttemptsState | null>(null);

/** The signed-in store's attempt log, shared by the Globe and Activity tabs. */
export function useAttempts(): AttemptsState {
  const state = useContext(AttemptsContext);
  if (!state) throw new Error('useAttempts must be used inside <AttemptsProvider>');
  return state;
}

/**
 * One live connection for the whole dashboard: a snapshot of the store's log,
 * then every new or updated attempt over Server-Sent Events. Both tabs read it,
 * so a payment shows up (and updates) in both at the same time.
 */
export function AttemptsProvider({ children }: { children: ReactNode }) {
  // The session lives in localStorage: read it as an external store. The
  // snapshot is a string so it stays referentially stable between reads.
  const session = useSyncExternalStore(subscribeToSession, readSession, () => null);
  const { profile } = useAccount();
  // The store's name and location come from Settings when set.
  const store = useMemo<Store | null>(() => {
    if (!session) return null;
    const base = storeForUser(JSON.parse(session) as User);
    const city = cityByName(profile.city);
    return {
      ...base,
      ...(profile.storeName ? { name: profile.storeName } : {}),
      ...(city ? { city: city.city, country: city.country, lat: city.lat, lon: city.lon } : {}),
    };
  }, [session, profile.storeName, profile.city]);
  const [attempts, setAttempts] = useState<Attempt[] | null>(null);
  const [connection, setConnection] = useState<Connection>('connecting');

  useEffect(() => {
    if (!store) return;
    let cancelled = false;
    const base = `/api/stores/${encodeURIComponent(store.id)}/attempts`;

    fetch(`${base}?limit=${KEEP}`, { cache: 'no-store' })
      .then((r) => r.json() as Promise<{ attempts: Attempt[] }>)
      .then(({ attempts: initial }) => {
        if (!cancelled) setAttempts((live) => merge(initial, live ?? []));
      })
      .catch(() => !cancelled && setAttempts((live) => live ?? []));

    const source = new EventSource(`${base}/stream`);
    source.addEventListener(STREAM_EVENT.ready, () => setConnection('live'));
    source.addEventListener(STREAM_EVENT.attempt, (event) => {
      const attempt = JSON.parse((event as MessageEvent<string>).data) as Attempt;
      setAttempts((prev) => merge([attempt], prev ?? []));
    });
    // EventSource reconnects by itself; just reflect it.
    source.onerror = () => setConnection('reconnecting');

    return () => {
      cancelled = true;
      source.close();
    };
  }, [store]);

  const value = useMemo(() => ({ store, attempts, connection }), [store, attempts, connection]);
  return <AttemptsContext.Provider value={value}>{children}</AttemptsContext.Provider>;
}

function readSession() {
  const user = currentUser();
  return user ? JSON.stringify(user) : null;
}

function subscribeToSession(onChange: () => void) {
  window.addEventListener('storage', onChange); // log in/out in another tab
  return () => window.removeEventListener('storage', onChange);
}

/** Newest first, no duplicates (an update replaces the older copy), bounded. */
function merge(incoming: Attempt[], current: Attempt[]) {
  const seen = new Set<string>();
  return [...incoming, ...current]
    .filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true)))
    .sort((a, b) => b.at - a.at)
    .slice(0, KEEP);
}
