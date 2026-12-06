import { twoFactorClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

/** Sign-up, login and logout from the browser. The server keeps the session in an httpOnly cookie. */
export const authClient = createAuthClient({
  plugins: [
    twoFactorClient({
      // The password was right and the account has two-factor login: ask for the
      // code. Outside React, so a full page load (it keeps ?next=).
      onTwoFactorRedirect() {
        window.location.assign(new URL(`/two-factor${window.location.search}`, window.location.origin).href);
      },
    }),
  ],
});
