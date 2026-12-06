import { LogOutButton } from '@/components/auth/LogOutButton';
import { SiteHeader } from '@/components/layout/SiteHeader';

// Everything in (app) is for signed-in users: proxy.ts sends everyone else to /login.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader actions={<LogOutButton />} />
      {children}
    </>
  );
}
