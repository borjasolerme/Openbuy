import * as stylex from '@stylexjs/stylex';
import { darkTheme, lightTheme } from '@/styles/themes';

export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'openbuy.theme';

/** Class names of the explicit themes, put on <html> by the toggle. */
export const THEME_CLASSES: Record<Theme, string> = {
  light: stylex.props(lightTheme).className ?? '',
  dark: stylex.props(darkTheme).className ?? '',
};

/**
 * Inline script for <head>: applies the saved theme before first paint, so
 * there is no flash. Without a saved theme, the system setting applies.
 */
export const themeScript = `try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)}),c=${JSON.stringify(
  THEME_CLASSES,
)};if(c[t]){var h=document.documentElement;h.className+=' '+c[t];h.dataset.theme=t;h.style.colorScheme=t}}catch(e){}`;
