'use client';

import { useRouter } from 'next/navigation';
import * as stylex from '@stylexjs/stylex';
import { Button, Stack } from '@/components/ui';
import { SiteHeader, type NavItem } from '@/components/showcase/SiteHeader';
import { useAuthRedirect } from '@/components/auth/useRedirect';
import { logOut } from '@/lib/auth';
import { media, space } from '@/styles/tokens.stylex';

const APP_NAV: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/store', label: 'Demo store' },
  { href: '/bank', label: 'Bank' },
  { href: '/rules', label: 'Rules' },
  { href: '/sdk', label: 'SDK' },
  { href: '/design-system', label: 'Design system' },
];

// Everything in (app) is behind login (client-side guard, demo auth).
export default function AppLayout({ children }: { children: React.ReactNode }) {
  useAuthRedirect('user');
  const router = useRouter();

  return (
    <>
      <SiteHeader
        nav={APP_NAV}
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
      {/* The header hides its nav below 1024px, so small screens get it here. */}
      <Stack as="nav" aria-label="App" direction="row" gap="xxs" wrap xstyle={styles.mobileNav}>
        {APP_NAV.map((item) => (
          <Button key={item.href} href={item.href} variant="ghost" size="sm">
            {item.label}
          </Button>
        ))}
      </Stack>
      {children}
    </>
  );
}

const styles = stylex.create({
  mobileNav: {
    display: { default: 'flex', [media.lg]: 'none' },
    paddingInline: space.gutter,
    paddingTop: space.sm,
  },
});
