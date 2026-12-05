import * as stylex from '@stylexjs/stylex';
import { colors, gradients, shadows } from './tokens.stylex';

/**
 * Explicit light and dark themes for the theme toggle (see ThemeToggle).
 * Without one of these classes on <html>, tokens follow the system setting.
 *
 * Keep in sync with the `default` / `[DARK]` values in tokens.stylex.ts.
 */

const lightColors = {
  bg: '#f8f8f6',
  bgSubtle: '#f2f2f0',
  surface: '#f1f1ef',
  surfaceRaised: '#fdfdfc',
  surfaceGlass: 'rgba(252, 252, 252, 0.65)',
  chrome: 'rgba(248, 248, 246, 0.92)',
  windowFrame: '#fdfdfc',
  windowSidebar: '#f9f9f8',
  windowMain: '#fcfcfc',
  windowRed: '#ff5f57',
  windowYellow: '#ffbd2e',
  windowGreen: '#28c840',
  fill: 'rgba(16, 16, 0, 0.04)',
  fillHover: 'rgba(10, 10, 10, 0.055)',
  fillActive: 'rgba(10, 10, 10, 0.08)',
  borderSubtle: '#f0f0ee',
  border: '#e9e9e7',
  borderStrong: '#d9d9d6',
  borderControl: 'rgba(37, 37, 37, 0.12)',
  borderFocus: 'rgba(10, 10, 10, 0.36)',
  textStrong: '#0a0a0a',
  text: '#0a0a0a',
  textBody: 'rgba(37, 37, 37, 0.75)',
  textNav: 'rgba(37, 37, 37, 0.6)',
  textSecondary: '#7d8187',
  textTertiary: '#9b9ea3',
  textDisabled: '#b8babe',
  textInverse: '#fdfdfc',
  textOnMedia: 'rgba(255, 255, 255, 0.78)',
  emphasis: '#0a0a0a',
  emphasisHover: '#2a2a2a',
  bubbleUser: '#0a0a0a',
  bubbleUserText: '#fdfdfc',
  bubbleAgent: 'rgba(16, 16, 0, 0.04)',
  bubbleAgentText: '#0a0a0a',
  accent: '#2f6fed',
  accentHover: '#1f5ad6',
  accentSubtle: 'rgba(47, 111, 237, 0.1)',
  success: '#1f8a65',
  successSubtle: 'rgba(31, 138, 101, 0.1)',
  warning: '#a86400',
  warningSubtle: 'rgba(214, 138, 0, 0.12)',
  danger: '#cf2d56',
  dangerSubtle: 'rgba(207, 45, 86, 0.1)',
  focusRing: 'rgba(47, 111, 237, 0.4)',
  globeOcean: '#dbe5ff',
  globeRim: '#7d9cf5',
  globeDot: '#4a6fd6',
};

const lightGradients = {
  glowBorder: 'linear-gradient(#f1f1ef, #f1f1ef), linear-gradient(120deg, #c2b9fb, #f7a7f4 35%, #fdcfc8 65%, #ffae6f)',
  spotlight: 'radial-gradient(60% 100% at 50% 0%, rgba(10, 10, 10, 0.04) 0%, rgba(10, 10, 10, 0) 80%)',
  sheen: 'linear-gradient(180deg, rgba(255, 255, 255, 0.6) 0%, rgba(255, 255, 255, 0) 40%)',
  fadeToBg: 'linear-gradient(180deg, rgba(248, 248, 246, 0) 0%, rgba(248, 248, 246, 0.03) 10%, rgba(248, 248, 246, 0.11) 20%, rgba(248, 248, 246, 0.24) 30%, rgba(248, 248, 246, 0.4) 40%, rgba(248, 248, 246, 0.57) 50%, rgba(248, 248, 246, 0.73) 60%, rgba(248, 248, 246, 0.86) 70%, rgba(248, 248, 246, 0.95) 80%, rgba(248, 248, 246, 1) 100%)',
};

const lightShadows = {
  raised: '0 1px 2px rgba(0, 0, 0, 0.04), 0 2px 8px rgba(0, 0, 0, 0.05)',
  menu: '0 2px 6px rgba(0, 0, 0, 0.06), 0 8px 12px rgba(0, 0, 0, 0.05)',
  diffuse: '0 0 0 1px #e9e9e7, 0 1px 2px rgba(0, 0, 0, 0.03)',
  focus: '0 0 0 3px rgba(47, 111, 237, 0.2)',
  focusDanger: '0 0 0 3px rgba(207, 45, 86, 0.18)',
  ring: 'inset 0 0 0 1px rgba(10, 10, 10, 0.08)',
};

const darkColors = {
  bg: '#131211',
  bgSubtle: '#161514',
  surface: '#181716',
  surfaceRaised: '#201f1d',
  surfaceGlass: 'rgba(28, 28, 26, 0.62)',
  chrome: 'rgba(19, 18, 17, 0.92)',
  windowFrame: '#201f1d',
  windowSidebar: '#1b1b19',
  windowMain: '#252524',
  windowRed: '#ff5f57',
  windowYellow: '#ffbd2e',
  windowGreen: '#28c840',
  fill: '#ffffff0f',
  fillHover: '#ffffff1f',
  fillActive: '#ffffff2e',
  borderSubtle: '#211f1e',
  border: '#2b2927',
  borderStrong: '#3d3a37',
  borderControl: 'rgba(255, 255, 255, 0.12)',
  borderFocus: '#ffffff5c',
  textStrong: '#ffffff',
  text: '#fcfcfc',
  textBody: 'rgba(255, 255, 255, 0.75)',
  textNav: 'rgba(255, 255, 255, 0.6)',
  textSecondary: '#9e9e9e',
  textTertiary: '#858585',
  textDisabled: '#636363',
  textInverse: '#201f1d',
  textOnMedia: 'rgba(255, 255, 255, 0.78)',
  emphasis: '#ffffff',
  emphasisHover: '#e8e8e5',
  bubbleUser: '#ecece8',
  bubbleUserText: '#141414',
  bubbleAgent: 'rgba(255, 255, 255, 0.06)',
  bubbleAgentText: '#f2f2f2',
  accent: '#64b5ff',
  accentHover: '#8ec9ff',
  accentSubtle: 'rgba(100, 181, 255, 0.12)',
  success: '#00c972',
  successSubtle: 'rgba(0, 201, 114, 0.12)',
  warning: '#f1b467',
  warningSubtle: 'rgba(241, 180, 103, 0.12)',
  danger: '#fc6b83',
  dangerSubtle: 'rgba(252, 107, 131, 0.12)',
  focusRing: 'rgba(100, 181, 255, 0.5)',
  globeOcean: '#0d1a3a',
  globeRim: '#3d6ee8',
  globeDot: '#7fa3ff',
};

const darkGradients = {
  glowBorder: 'linear-gradient(#181716, #181716), linear-gradient(120deg, #c2b9fb, #f7a7f4 35%, #fdcfc8 65%, #ffae6f)',
  spotlight: 'radial-gradient(60% 100% at 50% 0%, #ffffff1f 0%, #ffffff0a 50%, #ffffff00 80%)',
  sheen: 'linear-gradient(180deg, #ffffff0a 0%, #ffffff00 40%)',
  fadeToBg: 'linear-gradient(180deg, rgba(10, 10, 10, 0) 0%, rgba(10, 10, 10, 0.03) 10%, rgba(10, 10, 10, 0.11) 20%, rgba(10, 10, 10, 0.24) 30%, rgba(10, 10, 10, 0.4) 40%, rgba(10, 10, 10, 0.57) 50%, rgba(10, 10, 10, 0.73) 60%, rgba(10, 10, 10, 0.86) 70%, rgba(10, 10, 10, 0.95) 80%, rgba(10, 10, 10, 1) 100%)',
};

const darkShadows = {
  raised: '0 2px 8px #0000002e',
  menu: '0 2px 6px #0000004d, 0 8px 12px #00000040',
  diffuse: '0 0 0 1px #ffffff16, 0 12px 32px #00000040',
  focus: '0 0 0 3px rgba(100, 181, 255, 0.25)',
  focusDanger: '0 0 0 3px rgba(252, 107, 131, 0.22)',
  ring: 'inset 0 0 0 1px #ffffff1f',
};

const lightColorsTheme = stylex.createTheme(colors, lightColors);
const lightGradientsTheme = stylex.createTheme(gradients, lightGradients);
const lightShadowsTheme = stylex.createTheme(shadows, lightShadows);

const darkColorsTheme = stylex.createTheme(colors, darkColors);
const darkGradientsTheme = stylex.createTheme(gradients, darkGradients);
const darkShadowsTheme = stylex.createTheme(shadows, darkShadows);

export const lightTheme = [lightColorsTheme, lightGradientsTheme, lightShadowsTheme];
export const darkTheme = [darkColorsTheme, darkGradientsTheme, darkShadowsTheme];
