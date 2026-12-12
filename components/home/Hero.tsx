import Image from 'next/image';
import Link from 'next/link';

/**
 * Single hero banner — no slider, no gradient, no carousel JS.
 *
 * The illustration is a 25 KB JPEG, so it is marked `priority` (it is the LCP
 * element) and served through `next/image` at the exact rendered width.
 */
export function Hero() {
  return (
    <section className="bg-white">
      <div className="container-page grid items-center gap-6 py-7 sm:py-9 lg:grid-cols-2 lg:gap-12 lg:py-10">
        <div className="max-w-xl">
          <span className="badge border border-gold-200 bg-gold-50 text-[11px] font-semibold text-gold-800">
            Verified sellers · COD available
          </span>

          <h1 className="mt-3 text-[28px] font-bold leading-[1.15] tracking-tight text-ink sm:text-4xl lg:text-[44px]">
            Niyat Saaf, <span className="text-brand-700">Deal Laajawab.</span>
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-ink-soft sm:text-base">
            Trusted sellers. Honest prices. Har deal mein barakah.
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/search" className="btn-primary px-6">
              Shop Now
            </Link>
            <Link
              href="/become-a-seller"
              className="btn border border-brand-600 bg-white px-6 text-brand-700 hover:bg-brand-50"
            >
              Become a Seller
            </Link>
          </div>
        </div>

        <div className="relative h-[220px] w-full overflow-hidden rounded-2xl border border-line bg-mist sm:h-[290px] lg:h-[380px]">
          <Image
            src="/hero.jpg"
            alt="Attar, dates and modest wear from verified Tijaaret sellers"
            fill
            priority
            loading="eager"
            fetchPriority="high"
            sizes="(max-width: 1024px) 100vw, 50vw"
            className="object-cover"
          />
        </div>
      </div>
    </section>
  );
}
