'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as stylex from '@stylexjs/stylex';
import { AuthError, MIN_PASSWORD_LENGTH, signUp } from '@/lib/auth';
import { AuthCard } from './AuthCard';
import { useAuthRedirect, afterLoginPath } from './useRedirect';
import { linkStyles } from './linkStyles';

export function SignupForm() {
  const router = useRouter();
  useAuthRedirect('guest');

  return (
    <AuthCard
      title="Create your account"
      subtitle="It takes less than a minute."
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
      onSubmit={async ({ name, email, password, confirm }) => {
        if (password !== confirm) throw new AuthError('Passwords do not match.');
        await signUp({ name, email, password });
        router.push(afterLoginPath());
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
