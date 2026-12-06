import { toNextJsHandler } from 'better-auth/next-js';
import { auth } from '@/lib/auth';

// Sign-up, login, logout and the session, handled by Better Auth.
export const { GET, POST } = toNextJsHandler(auth);
