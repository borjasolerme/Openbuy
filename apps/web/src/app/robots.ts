import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

// Public pages are indexed. The dashboard, the API and the one-time auth pages are not.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/dashboard', '/two-factor', '/reset-password', '/verify-email', '/email-verified'],
    },
    sitemap: `${SITE.url}/sitemap.xml`,
    host: SITE.url,
  };
}
