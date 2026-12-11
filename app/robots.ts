import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/env';

/**
 * robots.txt
 *
 * Everything public is crawlable. Private or non-canonical surfaces are
 * disallowed: the admin/seller areas, account pages, auth endpoints, the API,
 * and search result pages (they are `noindex` and would only create thin
 * duplicates).
 */
export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/auth/',
          '/admin',
          '/account',
          '/orders',
          '/login',
          '/signup',
          '/search',
          '/seller/dashboard',
          '/seller/products',
          '/seller/orders',
          '/seller/settings',
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
