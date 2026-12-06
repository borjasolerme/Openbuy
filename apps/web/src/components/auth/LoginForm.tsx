'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as stylex from '@stylexjs/stylex';
import { authClient } from '@/lib/auth-client';
import { AuthCard } from './AuthCard';
import { afterLoginPath } from './useRedirect';
import { linkStyles } from './linkStyles';

export function LoginForm() {
  const router = useRouter();

  return (
    <AuthCard
      title="Welcome back"
      fields={[
        { label: 'Email', name: 'email', type: 'email', autoComplete: 'email', autoFocus: true },
        { label: 'Password', name: 'password', type: 'password', autoComplete: 'current-password' },
      ]}
      submitLabel="Log in"
      onSubmit={async ({ email, password }) => {
        const { error } = await authClient.signIn.email({ email: email ?? '', password: password ?? '' });
        if (error) throw new Error(error.status === 429 ? 'Too many attempts. Wait a minute and try again.' : 'Email or password is incorrect.');
        router.push(afterLoginPath());
        router.refresh();
      }}
      footer={
        <>
          Don&apos;t have an account?{' '}
          <Link href="/signup" {...stylex.props(linkStyles.link)}>
            Sign up
          </Link>
        </>
      }
    />
  );
}
