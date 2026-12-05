/**
 * Demo auth backed by localStorage. Browser-only.
 *
 * Passwords are salted and hashed with PBKDF2 (Web Crypto), but everything
 * lives in the browser, so this is NOT real security. Replace these functions
 * with calls to a backend before shipping; the UI depends only on this API.
 */

const USERS_KEY = 'openbuy.users';
const SESSION_KEY = 'openbuy.session';
const PBKDF2_ITERATIONS = 210_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const MIN_PASSWORD_LENGTH = 8;

/**
 * Fake demo account, shown on the login page. It is created in this browser
 * the first time someone logs in with it.
 */
export const DEMO_ACCOUNT = {
  name: 'Demo user',
  email: 'demo@openbuy.dev',
  password: 'openbuy-demo',
} as const;

export type User = { name: string; email: string };

type StoredUser = User & { salt: string; hash: string; createdAt: number };
type Session = { email: string; createdAt: number };

export class AuthError extends Error {
  override name = 'AuthError';
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    throw new AuthError('Could not save to browser storage. Is it disabled?');
  }
}

const toBase64 = (bytes: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const normalizeEmail = (email: unknown) => String(email ?? '').trim().toLowerCase();

async function hashPassword(password: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
    key,
    256,
  );
  return toBase64(bits);
}

const readUsers = () => read<Record<string, StoredUser>>(USERS_KEY, {});
const publicUser = ({ name, email }: StoredUser): User => ({ name, email });

function startSession(user: StoredUser): User {
  write(SESSION_KEY, { email: user.email, createdAt: Date.now() } satisfies Session);
  return publicUser(user);
}

export async function signUp(input: { name: unknown; email: unknown; password: unknown }): Promise<User> {
  const name = String(input.name ?? '').trim();
  const email = normalizeEmail(input.email);
  const password = String(input.password ?? '');

  if (!name) throw new AuthError('Please enter your name.');
  if (!EMAIL_RE.test(email)) throw new AuthError('Please enter a valid email address.');
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new AuthError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }

  const users = readUsers();
  if (users[email]) throw new AuthError('An account with this email already exists.');

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const user: StoredUser = {
    name,
    email,
    salt: toBase64(salt),
    hash: await hashPassword(password, salt),
    createdAt: Date.now(),
  };
  write(USERS_KEY, { ...users, [email]: user });
  return startSession(user);
}

export async function logIn(input: { email: unknown; password: unknown }): Promise<User> {
  const email = normalizeEmail(input.email);
  const password = String(input.password ?? '');
  if (email === DEMO_ACCOUNT.email && password === DEMO_ACCOUNT.password && !readUsers()[email]) {
    return signUp(DEMO_ACCOUNT);
  }
  const user = readUsers()[email];
  const hash = user && (await hashPassword(password, fromBase64(user.salt)));
  if (!user || hash !== user.hash) throw new AuthError('Email or password is incorrect.');
  return startSession(user);
}

export function logOut() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // storage unavailable: nothing to clear
  }
}

export function currentUser(): User | null {
  const session = read<Session | null>(SESSION_KEY, null);
  const user = session && readUsers()[session.email];
  return user ? publicUser(user) : null;
}
