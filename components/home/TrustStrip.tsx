import type { ReactNode } from 'react';

/**
 * Four promises, one thin row. Icons are inline SVG (no icon font, no extra
 * request) and the text is deliberately small so the strip never dominates.
 */
const ITEMS: { label: string; icon: ReactNode }[] = [
  {
    label: 'Verified Sellers',
    icon: (
      <>
        <path d="M12 3 4.5 6v5.2c0 4.3 3 8.2 7.5 9.3 4.5-1.1 7.5-5 7.5-9.3V6L12 3Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
  },
  {
    label: 'COD Available',
    icon: (
      <>
        <rect x="2.5" y="6.5" width="19" height="11" rx="2" />
        <circle cx="12" cy="12" r="2.6" />
        <path d="M6 10v4M18 10v4" />
      </>
    ),
  },
  {
    label: 'Easy Returns',
    icon: (
      <>
        <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1" />
        <path d="M3.5 4.5V9H8" />
      </>
    ),
  },
  {
    label: 'Local Sellers Near You',
    icon: (
      <>
        <path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
  },
];

export function TrustStrip() {
  return (
    <section aria-label="Why shop on Tijaaret" className="border-b border-line bg-mist">
      <ul className="container-page no-scrollbar flex h-[50px] items-center gap-6 overflow-x-auto sm:grid sm:grid-cols-4 sm:justify-items-center sm:gap-3">
        {ITEMS.map((item) => (
          <li
            key={item.label}
            className="flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-medium text-ink-soft md:text-xs"
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4 shrink-0 text-brand-600"
            >
              {item.icon}
            </svg>
            {item.label}
          </li>
        ))}
      </ul>
    </section>
  );
}
