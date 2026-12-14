import type { Metadata, Viewport } from 'next';
import { Poppins } from 'next/font/google';
import { env, getSiteUrl } from '@/lib/env';
import { CartProvider } from '@/context/CartContext';
import { OrganizationJsonLd } from '@/components/JsonLd';
import { Analytics, AnalyticsNoScript } from '@/components/analytics/Analytics';
import './globals.css';

/** Wordmark font — matches the geometric sans used in the logo. */
const brandFont = Poppins({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-brand',
  display: 'swap',
});

/**
 * Root layout.
 *
 * Deliberately does NOT read cookies/session so that public routes can be
 * statically rendered and CDN-cached (critical for SEO). The signed-in state is
 * hydrated by a small client component in the header instead.
 */

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),

  // The template is applied to any page that sets a plain string title.
  // Home title: "Tijaaret.com - Niyat Saaf, Deal Laajawab"
  title: {
    default: `${env.siteName}.com - ${env.siteTagline}`,
    template: `%s | ${env.siteName}.com`,
  },
  description:
    'Shop fashion, grocery, home, beauty, electronics and more from verified ' +
    'independent sellers across India. Fair prices, secure checkout, fast delivery.',

  applicationName: env.siteName,
  keywords: [
    'online marketplace india',
    'multi seller marketplace',
    'buy online india',
    'verified sellers',
    'fashion online',
    'grocery online',
    'home and kitchen',
    'attars and fragrance',
  ],
  authors: [{ name: env.siteName, url: siteUrl }],
  creator: env.siteName,
  publisher: env.siteName,
  category: 'shopping',

  alternates: { canonical: '/' },

  // Favicon artwork lives at public/tijaaret_favicon.png; the smaller sizes and
  // the .ico are generated from it (see public/README.md).
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '16x16 32x32 48x48' },
      { url: '/favicon-32x32.png', type: 'image/png', sizes: '32x32' },
      { url: '/favicon-16x16.png', type: 'image/png', sizes: '16x16' },
      { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
      { url: '/icon-512.png', type: 'image/png', sizes: '512x512' },
    ],
    shortcut: '/favicon.ico',
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },

  formatDetection: { telephone: false, email: false, address: false },

  openGraph: {
    type: 'website',
    siteName: env.siteName,
    locale: 'en_IN',
    url: siteUrl,
    title: `${env.siteName}.com - ${env.siteTagline}`,
    description:
      'A general online marketplace for buyers across India, with verified sellers and fair prices.',
  },

  twitter: {
    card: 'summary_large_image',
    title: `${env.siteName}.com - ${env.siteTagline}`,
    description:
      'A general online marketplace for buyers across India, with verified sellers and fair prices.',
  },

  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },

  ...(env.googleSiteVerification || env.bingSiteVerification || env.metaDomainVerification
    ? {
        verification: {
          ...(env.googleSiteVerification ? { google: env.googleSiteVerification } : {}),
          ...(env.bingSiteVerification || env.metaDomainVerification
            ? {
                other: {
                  ...(env.bingSiteVerification
                    ? { 'msvalidate.01': env.bingSiteVerification }
                    : {}),
                  ...(env.metaDomainVerification
                    ? { 'facebook-domain-verification': env.metaDomainVerification }
                    : {}),
                },
              }
            : {}),
        },
      }
    : {}),
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0F7A4D',
  colorScheme: 'light',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning className={brandFont.variable}>
      <body>
        {/* GTM / Meta fallbacks must sit immediately after <body>. */}
        <AnalyticsNoScript />
        {/* GTM container + optional GA4 / Meta Pixel (env-driven). */}
        <Analytics />
        {/* Cart state is client-side (localStorage) and shared by the header
            badge, /cart and /checkout — so the provider wraps the whole app. */}
        <CartProvider>{children}</CartProvider>
        {/* Organization + WebSite JSON-LD, emitted once for the whole site. */}
        <OrganizationJsonLd />
      </body>
    </html>
  );
}
