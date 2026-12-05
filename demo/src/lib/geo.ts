import type { RequestLocation } from '@openbuy/merchant';

/**
 * Where a request came from, read from the geolocation headers a CDN adds:
 * Vercel (`x-vercel-ip-*`) or Cloudflare (`cf-ip*`, with the "visitor
 * location headers" transform on). Undefined when neither is present, e.g. on
 * localhost.
 *
 * The shopping agent's requests come from this server, not from the person's
 * device, so the agent says where the person is in `x-buyer-ip-*` headers,
 * and those are read first. A CDN overwrites its own headers, so the agent
 * cannot reuse them. A real store should treat an agent's word as a claim.
 */
export function locationFromHeaders(headers: Headers): RequestLocation | undefined {
  for (const prefix of ['x-buyer-ip-', 'x-vercel-ip-', 'cf-ip']) {
    const country = headers.get(`${prefix}country`);
    const lat = Number(headers.get(`${prefix}latitude`));
    const lon = Number(headers.get(`${prefix}longitude`));
    if (!country || !Number.isFinite(lat) || !Number.isFinite(lon) || headers.get(`${prefix}latitude`) === null) continue;
    const city = headers.get(`${prefix}city`);
    return { country, lat, lon, ...(city ? { city: decodeURIComponent(city) } : {}) };
  }
  return undefined;
}

/** The person's location as headers, for a request the agent makes on their behalf. */
export function locationHeaders(place: RequestLocation): Record<string, string> {
  return {
    'x-buyer-ip-country': place.country,
    ...(place.city ? { 'x-buyer-ip-city': encodeURIComponent(place.city) } : {}),
    'x-buyer-ip-latitude': String(place.lat),
    'x-buyer-ip-longitude': String(place.lon),
  };
}

const globalForGeo = globalThis as typeof globalThis & { openbuyOwnLocation?: { at: number; place: Promise<RequestLocation | undefined> } };
const OWN_LOCATION_TTL_MS = 60 * 60 * 1000;

/**
 * Where this machine is, from its public IP. Development only: on localhost a
 * request arrives from 127.0.0.1 with no CDN headers, so there is nothing to
 * locate. One lookup per hour at a public geo-IP service; the service sees
 * the IP only because the request comes from it, and nothing else is sent.
 */
function ownLocation(): Promise<RequestLocation | undefined> {
  const cached = globalForGeo.openbuyOwnLocation;
  if (cached && Date.now() - cached.at < OWN_LOCATION_TTL_MS) return cached.place;
  const place = fetch('https://ipwho.is/', { signal: AbortSignal.timeout(4_000) })
    .then((r) => r.json() as Promise<{ success?: boolean; city?: string; country_code?: string; latitude?: number; longitude?: number }>)
    .then((d) =>
      d.success && d.country_code && typeof d.latitude === 'number' && typeof d.longitude === 'number'
        ? { country: d.country_code, lat: d.latitude, lon: d.longitude, ...(d.city ? { city: d.city } : {}) }
        : undefined,
    )
    .catch(() => undefined);
  globalForGeo.openbuyOwnLocation = { at: Date.now(), place };
  return place;
}

/**
 * Where the person using the app is: the CDN's headers in production, and in
 * development the location of this machine's public IP.
 */
export async function locationOfRequest(request: Request): Promise<RequestLocation | undefined> {
  return locationFromHeaders(request.headers) ?? (process.env.NODE_ENV === 'production' ? undefined : await ownLocation());
}
