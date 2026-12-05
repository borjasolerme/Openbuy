import { clientIp, handleCheckout } from '@/lib/checkout';
import { storeFor } from '@/lib/demo-route';

// Stands in for an AI agent, for the dashboard's "Try it" buttons: it sends the
// same checkout request an agent would, signed (Web Bot Auth) or unsigned, for
// the signed-in person (the buyer).
//
// SIMULATED LOCATION: on localhost there are no CDN geolocation headers, so the
// demo agent says where it is with Vercel-style headers, picked from a few
// cities agents run in. A real request gets them from the CDN.
const AGENT_CITIES = [
  { city: 'San Francisco', country: 'US', lat: 37.77, lon: -122.42 },
  { city: 'New York', country: 'US', lat: 40.71, lon: -74.01 },
  { city: 'London', country: 'GB', lat: 51.51, lon: -0.13 },
  { city: 'Berlin', country: 'DE', lat: 52.52, lon: 13.4 },
  { city: 'Madrid', country: 'ES', lat: 40.42, lon: -3.7 },
  { city: 'Tokyo', country: 'JP', lat: 35.68, lon: 139.69 },
];
export async function POST(request: Request, context: RouteContext<'/api/demo-store/[accountId]/agent'>) {
  const found = await storeFor(request, (await context.params).accountId);
  if (found instanceof Response) return found;
  const { productId, signed, buyer } = (await request.json().catch(() => ({}))) as {
    productId?: string;
    signed?: boolean;
    buyer?: { name?: unknown; email?: unknown };
  };
  const checkout = new Request(new URL(`${found.basePath}/checkout`, request.url), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': clientIp(request),
      ...geoHeaders(AGENT_CITIES[Math.floor(Math.random() * AGENT_CITIES.length)]!),
    },
    // Like a real agent, it says who it is buying for (the SDK reads `buyer`).
    body: JSON.stringify({ productId, ...(buyer && typeof buyer === 'object' ? { buyer } : {}) }),
  });
  return handleCheckout(found.store, signed ? await found.store.agent.sign(checkout) : checkout, found.basePath);
}

function geoHeaders(place: (typeof AGENT_CITIES)[number]): Record<string, string> {
  return {
    'x-vercel-ip-country': place.country,
    'x-vercel-ip-city': encodeURIComponent(place.city),
    'x-vercel-ip-latitude': String(place.lat),
    'x-vercel-ip-longitude': String(place.lon),
  };
}
