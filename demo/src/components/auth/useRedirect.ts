'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { currentUser } from '@/lib/auth';

/**
 * Client-side route guard for the demo auth.
 * - 'guest': for login/signup, sends signed-in users to /dashboard
 * - 'user': for private pages, sends guests to /login
 */
export function useAuthRedirect(access: 'guest' | 'user') {
  const router = useRouter();

  useEffect(() => {
    const user = currentUser();
    if (access === 'guest' && user) router.replace('/dashboard');
    if (access === 'user' && !user) router.replace('/login');
  }, [access, router]);
}
