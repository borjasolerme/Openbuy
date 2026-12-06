'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as stylex from '@stylexjs/stylex';
import { authClient } from '@/lib/auth-client';
import { MIN_PASSWORD_LENGTH } from '@/lib/password';
import { AuthCard } from './AuthCard';
import { linkStyles } from './linkStyles';

export function SignupForm() {
  const router = useRouter();

  return (
    <AuthCard
      title="Create your account"
      fields={[
        { label: 'Name', name: 'name', autoComplete: 'name', autoFocus: true },
        { label: 'Email', name: 'email', type: 'email', autoComplete: 'email' },
        {
          label: 'Password',
          name: 'password',
          type: 'password',
          autoComplete: 'new-password',
          minLength: MIN_PASSWORD_LENGTH,
          hint: `At least ${MIN_PASSWORD_LENGTH} characters.`,
        },
        { label: 'Confirm password', name: 'confirm', type: 'password', autoComplete: 'new-password' },
      ]}
      submitLabel="Create account"
      onSubmit={async ({ name = '', email = '', password = '', confirm }) => {
        if (!name.trim()) throw new Error('Please enter your name.');
        if (password.length < MIN_PASSWORD_LENGTH) throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
        if (password !== confirm) throw new Error('Passwords do not match.');
        const { error } = await authClient.signUp.email({ name: name.trim(), email: email.trim(), password, callbackURL: '/email-verified' });
        if (error?.code?.startsWith('USER_ALREADY_EXISTS')) throw new Error('An account with this email already exists.');
        if (error) throw new Error(error.message ?? 'Could not create the account. Please try again.');
        // No session yet: the account works once the email is confirmed.
        router.push(`/verify-email?email=${encodeURIComponent(email.trim())}`);
      }}
      footer={
        <>
          Already have an account?{' '}
          <Link href="/login" {...stylex.props(linkStyles.link)}>
            Log in
          </Link>
        </>
      }
    />
  );
}
