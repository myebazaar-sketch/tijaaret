/**
 * Extra header tags — the one place to add a new pixel or verification meta.
 *
 * Most vendors are already covered without editing this file:
 *   - Google Tag Manager  -> NEXT_PUBLIC_GTM_ID
 *   - GA4 (direct)        -> NEXT_PUBLIC_GA_MEASUREMENT_ID
 *   - Meta Pixel          -> NEXT_PUBLIC_META_PIXEL_ID
 *   - Google/Bing/Meta domain verification -> NEXT_PUBLIC_*_VERIFICATION
 *
 * For anything else (TikTok Pixel, Microsoft Clarity, Hotjar, LinkedIn Insight,
 * a custom <meta>), add it below. This component renders once in <body> and
 * `next/script` loads it exactly like the built-in tags; React hoists any
 * <meta> / <link> to <head>.
 *
 * Example — Microsoft Clarity:
 *
 *   import Script from 'next/script';
 *   ...
 *   <Script id="clarity" strategy="afterInteractive"
 *     dangerouslySetInnerHTML={{ __html: `(function(c,l,a,r,i,t,y){...})(window,document,"clarity","script","YOUR_ID");` }} />
 *
 * Example — Pinterest / site verification meta:
 *
 *   <meta name="p:domain_verify" content="YOUR_TOKEN" />
 *
 * Keep third-party IDs in environment variables when possible, so preview
 * deployments can be excluded from production reporting.
 */

export function ExtraHeadTags() {
  return <>{/* Add future vendor tags here. */}</>;
}
