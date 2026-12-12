import { env } from '@/lib/env';

/**
 * Thin brand strip above the header. Sits outside the sticky header, so it
 * scrolls away and never eats screen space while shopping.
 */
export function AnnouncementBar() {
  return (
    <div className="bg-brand-600">
      <p className="container-page flex h-8 items-center justify-center gap-2 text-center text-[11px] font-medium tracking-wide text-white sm:text-xs">
        <span aria-hidden className="hidden text-gold-300 sm:inline">
          ✦
        </span>
        {env.siteTagline}
        <span aria-hidden className="hidden text-gold-300 sm:inline">
          ✦
        </span>
      </p>
    </div>
  );
}
