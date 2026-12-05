'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { currentUser } from '@/lib/auth';

/**
 * Where to go after logging in: the private page that sent the visitor to
 * /login (`?next=/agent`), or the dashboard. Only same-site paths.
 */
export function afterLoginPath(): string {
  const next = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('next');
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
}

/**
 * Client-side route guard for the demo auth.
 * - 'guest': for login/signup, sends signed-in users on (to `next`, or /dashboard)
 * - 'user': for private pages, sends guests to /login, and back here afterwards
 */
export function useAuthRedirect(access: 'guest' | 'user') {
  const router = useRouter();

  useEffect(() => {
    const user = currentUser();
    if (access === 'guest' && user) router.replace(afterLoginPath());
    if (access === 'user' && !user) router.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
  }, [access, router]);
}
