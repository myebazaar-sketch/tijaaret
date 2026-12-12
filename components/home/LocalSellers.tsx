import Image from 'next/image';
import Link from 'next/link';
import { initials } from '@/lib/utils';
import type { PublicSeller } from '@/lib/types';

/**
 * Four approved stores, closest-to-home framing.
 * Logo is optional: the circular slot falls back to the store initials.
 */
function StoreLogo({ seller }: { seller: PublicSeller }) {
  const logo =
    seller.logo && (seller.logo.startsWith('http') || seller.logo.startsWith('/'))
      ? seller.logo
      : null;

  if (!logo) {
    return (
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-800 ring-1 ring-brand-100">
        {initials(seller.store_name)}
      </span>
    );
  }

  return (
    <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full bg-mist ring-1 ring-line">
      <Image src={logo} alt="" fill sizes="44px" className="object-cover" />
    </span>
  );
}

export function LocalSellers({ sellers }: { sellers: PublicSeller[] }) {
  if (sellers.length === 0) return null;

  return (
    <section aria-labelledby="local-sellers-heading" className="bg-white py-7 sm:py-9">
      <div className="container-page">
        <h2
          id="local-sellers-heading"
          className="text-lg font-bold tracking-tight text-ink sm:text-xl"
        >
          Apne Sheher Ke Sellers
        </h2>
        <p className="mt-1 text-xs text-ink-mute sm:text-sm">
          Un sellers se khareediye jo aapke paas hain.
        </p>

        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {sellers.map((seller) => {
            const place = [seller.city, seller.state].filter(Boolean).join(', ');
            const rating = Number(seller.rating) > 0 ? Number(seller.rating).toFixed(1) : null;

            return (
              <li
                key={seller.id}
                className="flex items-center gap-3 rounded-xl border border-line bg-white p-3"
              >
                <StoreLogo seller={seller} />

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{seller.store_name}</p>
                  <p className="mt-0.5 truncate text-[11px] text-ink-mute">
                    {place || 'India'}
                    {rating ? ` · ★ ${rating}` : ''}
                  </p>
                </div>

                <Link
                  href={`/seller/${seller.store_slug}`}
                  className="btn shrink-0 border border-brand-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-brand-700 hover:bg-brand-50"
                >
                  Visit Store
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
