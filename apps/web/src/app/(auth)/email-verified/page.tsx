import type { Metadata } from 'next';
import { EmailVerifiedNotice } from '@/components/auth/EmailVerifiedNotice';

export const metadata: Metadata = { title: 'Email confirmed', robots: { index: false, follow: false } };

export default function Page() {
  return <EmailVerifiedNotice />;
}
