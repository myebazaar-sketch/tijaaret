/**
 * Centralised environment access.
 *
 * Why not read `process.env` inline everywhere?
 *  - NEXT_PUBLIC_* values must be referenced statically so Next.js can inline
 *    them into the client bundle.
 *  - We want one place that knows which variables are optional, so `next build`
 *    never explodes just because a preview deployment lacks Supabase keys.
 */

export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
  serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',

  siteName: process.env.NEXT_PUBLIC_SITE_NAME || 'Tijaaret',
  siteTagline: process.env.NEXT_PUBLIC_SITE_TAGLINE || 'Niyat Saaf, Deal Laajawab',

  /**
   * Transactional email sender (lib/email/client.ts).
   * The domain must be verified at the email provider; `onboarding@resend.dev`
   * is Resend's test sender and only delivers to the account owner.
   */
  emailFrom: process.env.EMAIL_FROM || 'Tijaaret <onboarding@resend.dev>',

  googleSiteVerification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || '',
  bingSiteVerification: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION || '',
  metaDomainVerification: process.env.NEXT_PUBLIC_META_DOMAIN_VERIFICATION || '',

  // -------------------------------------------------------------------------
  // Measurement tags (components/analytics/Analytics.tsx). Public by nature.
  // -------------------------------------------------------------------------
  /** Google Tag Manager container. Defaults to the live Tijaaret container. */
  gtmId: process.env.NEXT_PUBLIC_GTM_ID || 'GTM-PMBPNNQ3',
  /** GA4 measurement id — only when GA4 is NOT fired from inside GTM. */
  gaMeasurementId: process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || '',
  /** Meta (Facebook/Instagram) Pixel id. */
  metaPixelId: process.env.NEXT_PUBLIC_META_PIXEL_ID || '',

  /**
   * Merchant return policy for Product rich results. Leave at 0 until a real
   * returns policy is published; then set the number of days (e.g. 7) and
   * optionally the policy page URL. Google shows "N-day returns" from this.
   */
  returnWindowDays: Number(process.env.NEXT_PUBLIC_RETURN_WINDOW_DAYS || 0) || 0,
  returnPolicyUrl: process.env.NEXT_PUBLIC_RETURN_POLICY_URL || '',

  /** Support email shown in the footer and on /contact. */
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'admin@tijaarte.com',
  /**
   * WhatsApp number in international format without punctuation, e.g.
   * `919876543210`. The footer hides the WhatsApp link until this is set, so we
   * never publish a placeholder number.
   */
  contactWhatsapp: (process.env.NEXT_PUBLIC_CONTACT_WHATSAPP || '').replace(/[^\d]/g, ''),
} as const;

/** True when the public Supabase credentials are present. */
export const isSupabaseConfigured = Boolean(env.supabaseUrl && env.supabaseAnonKey);

/**
 * Canonical site origin, no trailing slash.
 * Order of preference: explicit env var -> Vercel production domain -> localhost.
 */
export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/+$/, '');

  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return 'http://localhost:3000';
}

/** Throws a readable error instead of the opaque "fetch failed" you'd get otherwise. */
export function assertSupabaseConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error(
      'Supabase is not configured. Copy `.env.example` to `.env.local` and set ' +
        'NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.',
    );
  }
}

export function assertServiceRoleConfigured(): void {
  if (!env.serviceRoleKey) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY is missing. It is required for privileged ' +
        'server-only operations (never expose it to the browser).',
    );
  }
}
