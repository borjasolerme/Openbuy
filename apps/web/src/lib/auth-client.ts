import { createAuthClient } from 'better-auth/react';

/** Sign-up, login and logout from the browser. The server keeps the session in an httpOnly cookie. */
export const authClient = createAuthClient();
