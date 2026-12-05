import { DEMO_ACCOUNT, type User } from './auth';
import { MERCHANT } from './products';

/** The store a signed-in person runs. Its attempts are what the dashboard shows. */
export interface Store {
  id: string;
  name: string;
  city: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
  lat: number;
  lon: number;
  /**
   * True for the demo store: simulated attempts keep it busy, alongside the
   * real ones its SDK reports.
   */
  simulated: boolean;
}

export const DEMO_STORE: Store = {
  id: 'demo-store',
  name: MERCHANT,
  city: 'Dublin',
  country: 'IE',
  lat: 53.35,
  lon: -6.26,
  simulated: true,
};

/** Short, stable id from an email, so it never shows up in URLs. */
function hashId(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

/** The globe's store id for an account's email. The platform records reported decisions under it. */
export const storeIdForEmail = (email: string) =>
  email.trim().toLowerCase() === DEMO_ACCOUNT.email ? DEMO_STORE.id : `store-${hashId(email.trim().toLowerCase())}`;

/**
 * The demo account runs the demo store. Any other account gets its own empty
 * store (same location) until its SDK reports checkouts.
 */
export function storeForUser(user: User): Store {
  if (user.email === DEMO_ACCOUNT.email) return DEMO_STORE;
  return {
    ...DEMO_STORE,
    id: storeIdForEmail(user.email),
    name: `${user.name}'s store`,
    simulated: false,
  };
}

export const isSimulatedStore = (storeId: string) => storeId === DEMO_STORE.id;
