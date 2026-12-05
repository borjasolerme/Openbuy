import type { Metadata } from 'next';
import { SignupForm } from '@/components/auth/SignupForm';

export const metadata: Metadata = { title: 'Sign up' };

export default function Page() {
  return <SignupForm />;
}
