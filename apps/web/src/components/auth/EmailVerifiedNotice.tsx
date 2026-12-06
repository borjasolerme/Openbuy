'use client';

import { Button } from '@/components/ui';
import { AuthNotice } from './AuthNotice';
import { useSearchParam } from './useSearchParam';

/** Where the confirmation link lands: confirmed and signed in, or the link was no good. */
export function EmailVerifiedNotice() {
  const error = useSearchParam('error');
  if (error === undefined) return null;
  if (error) {
    return (
      <AuthNotice title="This link no longer works" actions={<Button href="/login">Log in</Button>}>
        It expired or was already used. Log in with your email and password, and we’ll send you a new one.
      </AuthNotice>
    );
  }
  return (
    <AuthNotice title="Email confirmed" actions={<Button href="/dashboard">Open the dashboard</Button>}>
      Your account is ready, and you’re signed in.
    </AuthNotice>
  );
}
