import { logIn } from '../auth.js';
import { AuthForm, Link } from '../lib/ui.js';

export function LoginPage({ navigate }) {
  return AuthForm({
    title: 'Welcome back',
    subtitle: 'Log in to your Openbuy account.',
    fields: [
      { label: 'Email', name: 'email', type: 'email', autocomplete: 'email' },
      { label: 'Password', name: 'password', type: 'password', autocomplete: 'current-password' },
    ],
    submitLabel: 'Log in',
    onSubmit: async (values) => {
      await logIn(values);
      navigate('/');
    },
    footer: ["Don't have an account? ", Link('Sign up', '#/signup')],
  });
}
