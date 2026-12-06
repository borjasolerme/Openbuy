'use client';

import { useState } from 'react';
import { Button } from '@/components/ui';
import { authClient } from '@/lib/auth-client';
import { MIN_PASSWORD_LENGTH } from '@/lib/password';
import { AuthCard } from './AuthCard';
import { AuthNotice } from './AuthNotice';
import { useSearchParam } from './useSearchParam';

/** Where the reset link lands, with the one-time token in the URL. */
export function ResetPasswordForm() {
  const token = useSearchParam('token');
  const error = useSearchParam('error');
  const [done, setDone] = useState(false);

  if (token === undefined) return null;
  if (done) {
    return (
      <AuthNotice title="Password changed" actions={<Button href="/login">Log in</Button>}>
        Log in with your new password. Every other session of your account was logged out.
      </AuthNotice>
    );
  }
  if (error || !token) {
    return (
      <AuthNotice title="This link no longer works" actions={<Button href="/forgot-password">Send a new link</Button>}>
        It expired or was already used. Reset links work once, for 1 hour.
      </AuthNotice>
    );
  }

  return (
    <AuthCard
      title="Choose a new password"
      fields={[
        {
          label: 'New password',
          name: 'password',
          type: 'password',
          autoComplete: 'new-password',
          autoFocus: true,
          minLength: MIN_PASSWORD_LENGTH,
          hint: `At least ${MIN_PASSWORD_LENGTH} characters.`,
        },
        { label: 'Confirm password', name: 'confirm', type: 'password', autoComplete: 'new-password' },
      ]}
      submitLabel="Change password"
      onSubmit={async ({ password = '', confirm }) => {
        if (password.length < MIN_PASSWORD_LENGTH) throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
        if (password !== confirm) throw new Error('Passwords do not match.');
        const { error: failed } = await authClient.resetPassword({ newPassword: password, token });
        if (failed?.code === 'INVALID_TOKEN') throw new Error('This link expired or was already used. Ask for a new one.');
        if (failed) throw new Error(failed.message ?? 'Could not change the password. Please try again.');
        setDone(true);
      }}
      footer={null}
    />
  );
}
