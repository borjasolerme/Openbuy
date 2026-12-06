import type { Metadata } from 'next';
import { EmailVerifiedNotice } from '@/components/auth/EmailVerifiedNotice';

export const metadata: Metadata = { title: 'Email confirmed' };

export default function Page() {
  return <EmailVerifiedNotice />;
}
