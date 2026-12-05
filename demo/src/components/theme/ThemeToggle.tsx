'use client';

import { useSyncExternalStore } from 'react';
import { Button } from '@/components/ui';
import { THEME_CLASSES, THEME_STORAGE_KEY, type Theme } from './themeClasses';

const EVENT = 'openbuy-theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function currentTheme(): Theme {
  const saved = document.documentElement.dataset.theme;
  if (saved === 'light' || saved === 'dark') return saved;
  return matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

function subscribe(onChange: () => void) {
  const media = matchMedia(DARK_QUERY);
  media.addEventListener('change', onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    media.removeEventListener('change', onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

function applyTheme(theme: Theme) {
  const html = document.documentElement;
  for (const cls of `${THEME_CLASSES.light} ${THEME_CLASSES.dark}`.split(' ')) {
    if (cls) html.classList.remove(cls);
  }
  for (const cls of THEME_CLASSES[theme].split(' ')) {
    if (cls) html.classList.add(cls);
  }
  html.dataset.theme = theme;
  html.style.colorScheme = theme;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // storage unavailable: the theme still applies for this page view
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Light / dark switch. Starts from the system setting. */
export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, currentTheme, () => 'light' as Theme);
  const next: Theme = theme === 'dark' ? 'light' : 'dark';

  return (
    <Button variant="ghost" size="sm" aria-label={`Switch to ${next} theme`} onClick={() => applyTheme(next)}>
      {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
    </Button>
  );
}

function SunIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  );
}
