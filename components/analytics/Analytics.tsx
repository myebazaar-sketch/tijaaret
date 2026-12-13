import Script from 'next/script';
import { env } from '@/lib/env';

/**
 * Third-party measurement tags, loaded once for the whole site.
 *
 * Configuration is environment-driven, so no code edit is needed to switch
 * accounts between environments:
 *
 *   NEXT_PUBLIC_GTM_ID               Google Tag Manager container (default: live)
 *   NEXT_PUBLIC_GA_MEASUREMENT_ID    GA4 measurement id — only if GA4 is NOT
 *                                    fired from inside GTM (avoids double views)
 *   NEXT_PUBLIC_META_PIXEL_ID        Meta (Facebook/Instagram) Pixel id
 *
 * Add any future vendor (TikTok, Clarity, Hotjar, LinkedIn Insight…) in
 * `components/analytics/extra-tags.tsx` so this file stays simple.
 */

/** Official GTM loader + the gtag bootstrap the container expects. */
function gtmSnippet(id: string): string {
  return `
(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});
var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';
j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${id}');
window.dataLayer = window.dataLayer || [];
window.gtag = window.gtag || function(){ window.dataLayer.push(arguments); };
window.gtag('js', new Date());
`.trim();
}

/** Direct gtag.js (GA4) — used only when NEXT_PUBLIC_GA_MEASUREMENT_ID is set. */
function gaSnippet(id: string): string {
  return `
window.dataLayer = window.dataLayer || [];
window.gtag = window.gtag || function(){ window.dataLayer.push(arguments); };
window.gtag('js', new Date());
window.gtag('config', '${id}');
`.trim();
}

/** Meta Pixel base code (PageView). */
function metaSnippet(id: string): string {
  return `
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${id}');
fbq('track', 'PageView');
`.trim();
}

/** Scripts that must load on the client. Render first inside <body>. */
export function Analytics() {
  const { gtmId, gaMeasurementId, metaPixelId } = env;

  return (
    <>
      {gtmId && (
        <Script
          id="gtm-container"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{ __html: gtmSnippet(gtmId) }}
        />
      )}

      {gaMeasurementId && (
        <>
          <Script
            id="ga4-src"
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(
              gaMeasurementId,
            )}`}
            strategy="afterInteractive"
          />
          <Script
            id="ga4-config"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{ __html: gaSnippet(gaMeasurementId) }}
          />
        </>
      )}

      {metaPixelId && (
        <Script
          id="meta-pixel"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{ __html: metaSnippet(metaPixelId) }}
        />
      )}
    </>
  );
}

/**
 * No-JS fallbacks. Must be the very first thing inside <body>, exactly as the
 * vendors specify — otherwise Google/Meta cannot count script-blocked visits.
 */
export function AnalyticsNoScript() {
  const { gtmId, metaPixelId } = env;
  if (!gtmId && !metaPixelId) return null;

  return (
    <noscript>
      {gtmId && (
        <iframe
          src={`https://www.googletagmanager.com/ns.html?id=${encodeURIComponent(gtmId)}`}
          height="0"
          width="0"
          style={{ display: 'none', visibility: 'hidden' }}
          title="Google Tag Manager"
        />
      )}
      {metaPixelId && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          height="1"
          width="1"
          style={{ display: 'none' }}
          alt=""
          src={`https://www.facebook.com/tr?id=${encodeURIComponent(
            metaPixelId,
          )}&ev=PageView&noscript=1`}
        />
      )}
    </noscript>
  );
}
