import * as stylex from '@stylexjs/stylex';

const DARK = '@media (prefers-color-scheme: dark)';

export const colors = stylex.defineVars({
  bg: { default: '#f4f5fa', [DARK]: '#0b0d12' },
  surface: { default: 'rgba(255, 255, 255, 0.82)', [DARK]: 'rgba(20, 23, 31, 0.82)' },
  text: { default: '#12141a', [DARK]: '#eef0f5' },
  muted: { default: '#5b6170', [DARK]: '#9aa1b2' },
  border: { default: '#d9dce6', [DARK]: '#2a2f3b' },
  accent: { default: '#4f46e5', [DARK]: '#818cf8' },
  accentText: { default: '#ffffff', [DARK]: '#0b0d12' },
  danger: { default: '#c62828', [DARK]: '#ff8a80' },
});

export const space = stylex.defineVars({
  xs: '4px',
  sm: '8px',
  md: '16px',
  lg: '24px',
  xl: '32px',
});

export const radius = stylex.defineVars({
  sm: '8px',
  md: '16px',
});
