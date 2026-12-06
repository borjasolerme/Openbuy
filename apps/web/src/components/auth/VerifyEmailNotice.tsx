'use client';

import { useState } from 'react';
import Link from 'next/link';
import * as stylex from '@stylexjs/stylex';
import { Button } from '@/components/ui';
import { authClient } from '@/lib/auth-client';
import { AuthNotice } from './AuthNotice';
import { linkStyles } from './linkStyles';
import { useSearchParam } from './useSearchParam';

/** After sign-up: the account works once the email is confirmed. */
export function VerifyEmailNotice() {
  const email = useSearchParam('email');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');

  async function resend() {
    if (!email) return;
    setStatus('sending');
    const { error } = await authClient.sendVerificationEmail({ email, callbackURL: '/email-verified' });
    setStatus(error ? 'failed' : 'sent');
  }

  return (
    <AuthNotice
      title="Check your inbox"
      actions={
        <>
          {email ? (
            <Button variant="secondary" size="sm" disabled={status === 'sending'} onClick={() => void resend()}>
              {status === 'sending' ? 'Sending…' : 'Send the link again'}
            </Button>
          ) : null}
          <Button href="/login" variant="ghost" size="sm">
            Back to log in
          </Button>
        </>
      }
    >
      We sent a link to {email ? <strong>{email}</strong> : 'your email'}. Open it to confirm your address and finish
      creating your account. It works for 1 hour.
      {status === 'sent' ? ' A new link is on its way.' : null}
      {status === 'failed' ? ' We couldn’t send it right now. Wait a few minutes and try again.' : null}{' '}
      Wrong address?{' '}
      <Link href="/signup" {...stylex.props(linkStyles.link)}>
        Sign up again
      </Link>
      .
    </AuthNotice>
  );
}
