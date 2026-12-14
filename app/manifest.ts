import type { MetadataRoute } from 'next';
import { env } from '@/lib/env';

/**
 * Web app manifest — generated from the same artwork as the favicon so an
 * "Add to Home Screen" install on Android uses the Tijaaret mark.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${env.siteName}.com - ${env.siteTagline}`,
    short_name: env.siteName,
    description:
      'Shop fashion, grocery, home, beauty, electronics and more from verified ' +
      'independent sellers across India.',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#0F7A4D',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
