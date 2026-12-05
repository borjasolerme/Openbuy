import stylex from '@stylexjs/eslint-plugin';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['.next/**', 'node_modules/**', 'next-env.d.ts'] },
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { '@stylexjs': stylex },
    rules: {
      // Rejects unknown properties and invalid values in stylex.create.
      '@stylexjs/valid-styles': 'error',
      // Bans multi-value shorthands, including `border`, `borderTop`, …:
      // always write borderWidth / borderStyle / borderColor separately.
      '@stylexjs/valid-shorthands': 'error',
      // Flags styles defined in stylex.create but never used.
      '@stylexjs/no-unused': 'error',
    },
  },
  {
    files: ['*.config.js'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
);
