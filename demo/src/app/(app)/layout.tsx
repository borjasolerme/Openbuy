'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui';
import { SiteHeader } from '@/components/showcase/SiteHeader';
import { useAuthRedirect } from '@/components/auth/useRedirect';
import { logOut } from '@/lib/auth';

// Everything in (app) is behind login (client-side guard, demo auth).
export default function AppLayout({ children }: { children: React.ReactNode }) {
  useAuthRedirect('user');
  const router = useRouter();

  return (
    <>
      <SiteHeader
        actions={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              logOut();
              router.push('/login');
            }}
          >
            Log out
          </Button>
        }
      />
      {children}
    </>
  );
}
