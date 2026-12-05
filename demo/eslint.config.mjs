import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import stylex from '@stylexjs/eslint-plugin';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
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
  globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts', 'agent/**']),
]);
