import { cacheLife } from 'next/cache';

export const GITHUB_REPO = 'borjasolerme/Openbuy';
export const GITHUB_URL = `https://github.com/${GITHUB_REPO}`;

/** The repo's star count, refreshed hourly. `null` when GitHub can't be reached. */
export async function getStarCount(): Promise<number | null> {
  'use cache';
  cacheLife('hours');
  try {
    const response = await fetch(`https://api.github.com/repos/${GITHUB_REPO}`, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return null;
    const { stargazers_count } = (await response.json()) as { stargazers_count?: number };
    return typeof stargazers_count === 'number' ? stargazers_count : null;
  } catch {
    return null;
  }
}
