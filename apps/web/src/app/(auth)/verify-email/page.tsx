import type { Metadata } from 'next';
import { VerifyEmailNotice } from '@/components/auth/VerifyEmailNotice';

export const metadata: Metadata = { title: 'Confirm your email' };

export default function Page() {
  return <VerifyEmailNotice />;
}
