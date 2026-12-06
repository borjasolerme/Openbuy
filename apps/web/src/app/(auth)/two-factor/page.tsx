import type { Metadata } from 'next';
import { TwoFactorForm } from '@/components/auth/TwoFactorForm';

export const metadata: Metadata = { title: 'Two-factor login' };

export default function Page() {
  return <TwoFactorForm />;
}
