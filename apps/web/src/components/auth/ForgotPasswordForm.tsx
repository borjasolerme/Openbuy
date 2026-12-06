'use client';

import { useState } from 'react';
import Link from 'next/link';
import * as stylex from '@stylexjs/stylex';
import { Button } from '@/components/ui';
import { authClient } from '@/lib/auth-client';
import { AuthCard } from './AuthCard';
import { AuthNotice } from './AuthNotice';
import { linkStyles } from './linkStyles';

export function ForgotPasswordForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);

  if (sentTo) {
    return (
      <AuthNotice title="Check your inbox" actions={<Button href="/login" variant="secondary" size="sm">Back to log in</Button>}>
        If an account uses <strong>{sentTo}</strong>, we sent it a link to choose a new password. It works once, for 1 hour.
      </AuthNotice>
    );
  }

  return (
    <AuthCard
      title="Reset your password"
      subtitle="We’ll email you a link to choose a new one."
      fields={[{ label: 'Email', name: 'email', type: 'email', autoComplete: 'email', autoFocus: true }]}
      submitLabel="Send the link"
      onSubmit={async ({ email = '' }) => {
        const { error } = await authClient.requestPasswordReset({ email: email.trim(), redirectTo: '/reset-password' });
        if (error?.status === 429) throw new Error('Too many requests. Wait a while and try again.');
        if (error) throw new Error('We couldn’t send the link right now. Please try again.');
        // The same answer whether or not the address has an account.
        setSentTo(email.trim());
      }}
      footer={
        <Link href="/login" {...stylex.props(linkStyles.link)}>
          Back to log in
        </Link>
      }
    />
  );
}
