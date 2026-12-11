/** @type {import('next').NextConfig} */

// Supabase project host is derived from the public env var so <Image /> can
// optimise files served from Supabase Storage. Wildcard subdomain keeps this
// working across local / preview / production projects.
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,

  // Server Actions reject a POST when `x-forwarded-host` differs from `origin`.
  // That is exactly what happens behind a proxy: GitHub Codespaces port
  // forwarding, or a custom domain in front of the deployment. Vercel's own
  // hostname is trusted automatically; these extras keep local/preview working.
  experimental: {
    serverActions: {
      allowedOrigins: (() => {
        const origins = ['localhost:3000', '127.0.0.1:3000'];

        // Codespaces forwards :3000 as <codespace>-3000.<domain>
        if (process.env.CODESPACE_NAME) {
          const domain =
            process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN || 'app.github.dev';
          origins.push(`${process.env.CODESPACE_NAME}-3000.${domain}`);
        }

        if (process.env.VERCEL_URL) origins.push(process.env.VERCEL_URL);

        // Custom canonical domain, when it proxies to this deployment.
        const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
        if (siteUrl) {
          try {
            origins.push(new URL(siteUrl).host);
          } catch {
            /* ignore malformed value */
          }
        }

        return origins;
      })(),
    },
  },

  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
      {
        protocol: 'https',
        hostname: '*.supabase.in',
        pathname: '/storage/v1/object/public/**',
      },
      // YouTube video thumbnails used by the product gallery and product cards.
      {
        protocol: 'https',
        hostname: 'i.ytimg.com',
        pathname: '/vi/**',
      },
    ],
    formats: ['image/avif', 'image/webp'],
  },

  // Basic hardening. SEO-friendly: no X-Frame-Options on public pages needed,
  // but DENY is safe for a marketplace with no embeds.
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
