/**
 * Demo auth backed by localStorage.
 *
 * Passwords are salted and hashed with PBKDF2 (Web Crypto), but everything
 * lives in the browser, so this is NOT real security. Swap these functions for
 * calls to a backend before shipping; the pages only depend on this interface.
 */

const USERS_KEY = 'openbuy.users';
const SESSION_KEY = 'openbuy.session';
const PBKDF2_ITERATIONS = 210_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const MIN_PASSWORD_LENGTH = 8;

export class AuthError extends Error {
  name = 'AuthError';
}

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    throw new AuthError('Could not save to browser storage. Is it disabled?');
  }
}

const toBase64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromBase64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const normalizeEmail = (email) => String(email ?? '').trim().toLowerCase();

async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
    key,
    256,
  );
  return toBase64(bits);
}

function publicUser(user) {
  return { name: user.name, email: user.email };
}

function startSession(user) {
  write(SESSION_KEY, { email: user.email, createdAt: Date.now() });
  return publicUser(user);
}

export async function signUp({ name, email, password }) {
  name = String(name ?? '').trim();
  email = normalizeEmail(email);
  password = String(password ?? '');

  if (!name) throw new AuthError('Please enter your name.');
  if (!EMAIL_RE.test(email)) throw new AuthError('Please enter a valid email address.');
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new AuthError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }

  const users = read(USERS_KEY, {});
  if (users[email]) throw new AuthError('An account with this email already exists.');

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const user = {
    name,
    email,
    salt: toBase64(salt),
    hash: await hashPassword(password, salt),
    createdAt: Date.now(),
  };
  write(USERS_KEY, { ...users, [email]: user });
  return startSession(user);
}

export async function logIn({ email, password }) {
  email = normalizeEmail(email);
  const user = read(USERS_KEY, {})[email];
  const hash = user && (await hashPassword(String(password ?? ''), fromBase64(user.salt)));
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

export function currentUser() {
  const session = read(SESSION_KEY, null);
  const user = session && read(USERS_KEY, {})[session.email];
  return user ? publicUser(user) : null;
}
