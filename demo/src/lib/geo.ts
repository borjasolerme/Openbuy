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

/**
 * SIMULATED LOCATION: on localhost there are no CDN geolocation headers, so
 * the demo's agent says where it runs with Vercel-style headers, picked from
 * a few cities agents run in. A real request gets them from the CDN.
 */
const AGENT_CITIES = [
  { city: 'San Francisco', country: 'US', lat: 37.77, lon: -122.42 },
  { city: 'New York', country: 'US', lat: 40.71, lon: -74.01 },
  { city: 'London', country: 'GB', lat: 51.51, lon: -0.13 },
  { city: 'Berlin', country: 'DE', lat: 52.52, lon: 13.4 },
  { city: 'Madrid', country: 'ES', lat: 40.42, lon: -3.7 },
  { city: 'Tokyo', country: 'JP', lat: 35.68, lon: 139.69 },
];

export function simulatedAgentLocationHeaders(): Record<string, string> {
  const place = AGENT_CITIES[Math.floor(Math.random() * AGENT_CITIES.length)]!;
  return {
    'x-vercel-ip-country': place.country,
    'x-vercel-ip-city': encodeURIComponent(place.city),
    'x-vercel-ip-latitude': String(place.lat),
    'x-vercel-ip-longitude': String(place.lon),
  };
}
