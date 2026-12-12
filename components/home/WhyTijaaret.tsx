import type { ReactNode } from 'react';

/**
 * Three short promises only — the homepage should not read like a pitch deck.
 */
const BOXES: { title: string; line: string; icon: ReactNode }[] = [
  {
    title: 'Seller Ko Izzat',
    line: 'Apna store, apni pehchan, apna hisaab.',
    icon: (
      <>
        <path d="M3 9.5 5 5h14l2 4.5" />
        <path d="M4 9.5V19h16V9.5" />
        <path d="M9.5 19v-5h5v5" />
      </>
    ),
  },
  {
    title: 'Buyer Ko Bharosa',
    line: 'Verified sellers, saaf description, COD available.',
    icon: (
      <>
        <path d="M12 3 4.5 6v5.2c0 4.3 3 8.2 7.5 9.3 4.5-1.1 7.5-5 7.5-9.3V6L12 3Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
  },
  {
    title: 'Har Deal Mein Barkat',
    line: 'Niyat saaf hogi, toh deal apne aap laajawab hogi.',
    icon: (
      <>
        <path d="M12 3.5 13.9 9l5.6.2-4.4 3.4 1.6 5.4-4.7-3.2-4.7 3.2 1.6-5.4L4.5 9.2 10.1 9 12 3.5Z" />
      </>
    ),
  },
];

export function WhyTijaaret() {
  return (
    <section aria-labelledby="why-heading" className="bg-mist py-7 sm:py-9">
      <div className="container-page">
        <h2 id="why-heading" className="text-lg font-bold tracking-tight text-ink sm:text-xl">
          Why Tijaaret
        </h2>

        <ul className="mt-4 grid gap-3 sm:grid-cols-3">
          {BOXES.map((box) => (
            <li key={box.title} className="rounded-xl border border-line bg-white p-4">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-50 text-brand-700">
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                >
                  {box.icon}
                </svg>
              </span>
              <h3 className="mt-3 text-sm font-semibold text-ink">{box.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-mute">{box.line}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
