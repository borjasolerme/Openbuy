import type { Metadata } from 'next';
import { LoginForm } from '@/components/auth/LoginForm';

export const metadata: Metadata = {
  title: 'Log in',
  description: 'Log in to Openbuy to see what AI agents try to buy from you, and to set your guardrails.',
  alternates: { canonical: '/login' },
};

export default function Page() {
  return <LoginForm />;
}
