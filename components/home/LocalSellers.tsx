import Image from 'next/image';
import Link from 'next/link';
import { initials } from '@/lib/utils';
import type { PublicSeller } from '@/lib/types';

/**
 * Approved store logo. The circular slot falls back to store initials so the
 * row stays symmetrical before every seller has uploaded a logo.
 */
function StoreLogo({ seller }: { seller: PublicSeller }) {
  const logo =
    seller.logo && (seller.logo.startsWith('http') || seller.logo.startsWith('/'))
      ? seller.logo
      : null;

  if (!logo) {
    return (
      <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-800 ring-1 ring-brand-100">
        {initials(seller.store_name)}
      </span>
    );
  }

  return (
    <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full bg-mist ring-1 ring-line">
      <Image src={logo} alt="" fill sizes="56px" className="object-cover" />
    </span>
  );
}

export function LocalSellers({ sellers }: { sellers: PublicSeller[] }) {
  if (sellers.length === 0) return null;

  return (
    <section aria-labelledby="local-sellers-heading" className="bg-mist py-7 sm:py-9">
      <div className="container-page">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="local-sellers-heading"
              className="text-lg font-bold tracking-tight text-ink sm:text-xl"
            >
              Apne Sheher Ke Sellers
            </h2>
            <p className="mt-1 text-xs text-ink-mute sm:text-sm">
              Verified stores — logo par click karke poora catalogue dekhiye.
            </p>
          </div>
          <Link
            href="/become-a-seller"
            className="shrink-0 text-xs font-semibold text-brand-700 hover:underline sm:text-sm"
          >
            Become a seller →
          </Link>
        </div>

        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {sellers.slice(0, 6).map((seller) => {
            const place = [seller.city, seller.state].filter(Boolean).join(', ');
            const rating = Number(seller.rating) > 0 ? Number(seller.rating).toFixed(1) : null;

            return (
              <li key={seller.id}>
                <Link
                  href={`/seller/${seller.store_slug}`}
                  className="group flex h-full flex-col items-center gap-2 rounded-2xl border border-line bg-white p-3 text-center transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-sm"
                >
                  <StoreLogo seller={seller} />

                  <span className="line-clamp-2 text-[13px] font-semibold leading-snug text-ink group-hover:text-brand-700">
                    {seller.store_name}
                  </span>

                  <span className="line-clamp-1 text-[11px] text-ink-mute">
                    {place || 'India'}
                    {rating ? ` · ★ ${rating}` : ''}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
