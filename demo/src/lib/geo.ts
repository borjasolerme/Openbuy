import type { RequestLocation } from '@openbuy/merchant';

/**
 * Where a request came from, read from the geolocation headers a CDN adds:
 * Vercel (`x-vercel-ip-*`) or Cloudflare (`cf-ip*`, with the "visitor
 * location headers" transform on). Undefined when neither is present, e.g. on
 * localhost.
 */
export function locationFromHeaders(headers: Headers): RequestLocation | undefined {
  for (const prefix of ['x-vercel-ip-', 'cf-ip']) {
    const country = headers.get(`${prefix}country`);
    const lat = Number(headers.get(`${prefix}latitude`));
    const lon = Number(headers.get(`${prefix}longitude`));
    if (!country || !Number.isFinite(lat) || !Number.isFinite(lon) || headers.get(`${prefix}latitude`) === null) continue;
    const city = headers.get(`${prefix}city`);
    return { country, lat, lon, ...(city ? { city: decodeURIComponent(city) } : {}) };
  }
  return undefined;
}
