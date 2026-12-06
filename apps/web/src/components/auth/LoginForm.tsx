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
      onSubmit={async ({ email = '', password = '' }) => {
        const { data, error } = await authClient.signIn.email({ email: email.trim(), password, callbackURL: '/email-verified' });
        if (error?.code === 'EMAIL_NOT_VERIFIED') {
          throw new Error(`Confirm your email first. We sent a new link to ${email.trim()}.`);
        }
        if (error?.status === 429) throw new Error('Too many attempts. Wait a minute and try again.');
        if (error) throw new Error('Email or password is incorrect.');
        // Two-factor login: the client plugin is already taking the browser to /two-factor.
        if (data && 'twoFactorRedirect' in data && data.twoFactorRedirect) return;
        router.push(afterLoginPath());
        router.refresh();
      }}
      footer={
        <>
          <Link href="/forgot-password" {...stylex.props(linkStyles.link)}>
            Forgot your password?
          </Link>
          <br />
          Don&apos;t have an account?{' '}
          <Link href="/signup" {...stylex.props(linkStyles.link)}>
            Sign up
          </Link>
        </>
      }
    />
  );
}
