/**
 * Analytics helpers (client-safe).
 *
 * The tags themselves are loaded once in the root layout by
 * `components/analytics/Analytics.tsx`:
 *   - Google Tag Manager  (NEXT_PUBLIC_GTM_ID, defaults to the live container)
 *   - Google Analytics 4  (optional, only when not handled inside GTM)
 *   - Meta Pixel          (optional)
 *
 * Use `trackEvent()` for GTM/GA4 custom events and `trackMetaEvent()` for Meta
 * standard events. Both are no-ops on the server and when the tag is absent.
 */

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  }
}

/** Push a GTM event (also visible to GA4 tags configured inside GTM). */
export function trackEvent(event: string, params: Record<string, unknown> = {}): void {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event, ...params });
}

/** Push a Meta Pixel standard event, e.g. `trackMetaEvent('AddToCart', {...})`. */
export function trackMetaEvent(event: string, params: Record<string, unknown> = {}): void {
  if (typeof window === 'undefined' || typeof window.fbq !== 'function') return;
  window.fbq('track', event, params);
}
