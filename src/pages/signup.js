import { AuthError, MIN_PASSWORD_LENGTH, signUp } from '../auth.js';
import { AuthForm, Link } from '../lib/ui.js';

export function SignupPage({ navigate }) {
  return AuthForm({
    title: 'Create your account',
    subtitle: 'It takes less than a minute.',
    fields: [
      { label: 'Name', name: 'name', type: 'text', autocomplete: 'name' },
      { label: 'Email', name: 'email', type: 'email', autocomplete: 'email' },
      {
        label: `Password (min. ${MIN_PASSWORD_LENGTH} characters)`,
        name: 'password',
        type: 'password',
        autocomplete: 'new-password',
        minlength: MIN_PASSWORD_LENGTH,
      },
      { label: 'Confirm password', name: 'confirm', type: 'password', autocomplete: 'new-password' },
    ],
    submitLabel: 'Sign up',
    onSubmit: async ({ confirm, ...values }) => {
      if (values.password !== confirm) throw new AuthError('Passwords do not match.');
      await signUp(values);
      navigate('/');
    },
    footer: ['Already have an account? ', Link('Log in', '#/login')],
  });
}
