import type { Metadata } from 'next';
import { SignupForm } from '@/components/auth/SignupForm';

export const metadata: Metadata = {
  title: 'Sign up',
  description: 'Create an Openbuy account to get an API key and set the guardrails for purchases by AI agents.',
  alternates: { canonical: '/signup' },
};

export default function Page() {
  return <SignupForm />;
}
