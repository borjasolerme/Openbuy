'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { STREAM_EVENT, type Attempt } from '@/lib/attempts';
import { storeCity } from '@/lib/cities';
import { useAccount } from './AccountContext';

const KEEP = 500;

export type Connection = 'connecting' | 'live' | 'reconnecting';

/** The signed-in user's business, as the globe draws it. */
export interface Store {
  id: string;
  name: string;
  city: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
  lat: number;
  lon: number;
}

export interface AttemptsState {
  store: Store;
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
 * then every new or updated attempt over Server-Sent Events, starting after
 * the snapshot's last event. Both tabs read it, so a payment shows up (and
 * updates) in both at the same time.
 */
export function AttemptsProvider({ children }: { children: ReactNode }) {
  const { accountId, profile } = useAccount();
  // The store's name and location come from Settings.
  const store = useMemo<Store>(() => {
    const { city, country, lat, lon } = storeCity(profile.city);
    return { id: accountId, name: profile.storeName ?? 'Your business', city, country, lat, lon };
  }, [accountId, profile.storeName, profile.city]);
  const [attempts, setAttempts] = useState<Attempt[] | null>(null);
  const [connection, setConnection] = useState<Connection>('connecting');

  useEffect(() => {
    let source: EventSource | null = null;
    let cancelled = false;

    fetch(`/api/v1/attempts?limit=${KEEP}`, { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<{ attempts: Attempt[]; lastEventId: number }>) : Promise.reject(new Error(String(r.status)))))
      .then(({ attempts: initial, lastEventId }) => {
        if (cancelled) return;
        setAttempts((live) => merge(initial, live ?? []));
        source = new EventSource(`/api/v1/attempts/stream?after=${lastEventId}`);
        source.addEventListener(STREAM_EVENT.ready, () => setConnection('live'));
        source.addEventListener(STREAM_EVENT.attempt, (event) => {
          const attempt = JSON.parse((event as MessageEvent<string>).data) as Attempt;
          setAttempts((prev) => merge([attempt], prev ?? []));
        });
        // EventSource reconnects by itself, from the last event id it got; just reflect it.
        source.onerror = () => setConnection('reconnecting');
      })
      .catch(() => {
        if (cancelled) return;
        setAttempts((live) => live ?? []);
        setConnection('reconnecting');
      });

    return () => {
      cancelled = true;
      source?.close();
    };
  }, []);

  const value = useMemo(() => ({ store, attempts, connection }), [store, attempts, connection]);
  return <AttemptsContext.Provider value={value}>{children}</AttemptsContext.Provider>;
}

/** Newest first, no duplicates (an update replaces the older copy), bounded. */
function merge(incoming: Attempt[], current: Attempt[]) {
  const seen = new Set<string>();
  return [...incoming, ...current]
    .filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true)))
    .sort((a, b) => b.at - a.at)
    .slice(0, KEEP);
}
