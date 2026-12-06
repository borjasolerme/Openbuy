/**
 * Where to go after logging in: the private page that sent the visitor to
 * /login (`?next=/dashboard#settings`), or the dashboard. Only same-site paths.
 */
export function afterLoginPath(): string {
  const next = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('next');
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
}
