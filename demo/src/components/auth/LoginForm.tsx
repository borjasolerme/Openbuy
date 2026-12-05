'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as stylex from '@stylexjs/stylex';
import { logIn } from '@/lib/auth';
import { AuthCard } from './AuthCard';
import { DemoAccount } from './DemoAccount';
import { useAuthRedirect, afterLoginPath } from './useRedirect';
import { linkStyles } from './linkStyles';

export function LoginForm() {
  const router = useRouter();
  useAuthRedirect('guest');

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Log in to your Openbuy account."
      before={<DemoAccount />}
      fields={[
        { label: 'Email', name: 'email', type: 'email', autoComplete: 'email', autoFocus: true },
        { label: 'Password', name: 'password', type: 'password', autoComplete: 'current-password' },
      ]}
      submitLabel="Log in"
      onSubmit={async (values) => {
        await logIn({ email: values.email, password: values.password });
        router.push(afterLoginPath());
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
