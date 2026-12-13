import Link from 'next/link';
import { HomeProductCard } from '@/components/home/HomeProductCard';
import type { ProductWithRelations } from '@/lib/types';

/**
 * One homepage shelf: exactly four product cards, two per row on phones and
 * four across from `lg`. Sections alternate white / mist for rhythm.
 */
export function ProductRail({
  id,
  title,
  subtitle,
  href,
  hrefLabel = 'View all',
  products,
  tone = 'white',
  emptyText = 'New listings land here as soon as they are approved.',
}: {
  id: string;
  title: string;
  subtitle?: string;
  href?: string;
  hrefLabel?: string;
  products: ProductWithRelations[];
  tone?: 'white' | 'mist';
  emptyText?: string;
}) {
  return (
    <section
      aria-labelledby={`${id}-heading`}
      className={tone === 'mist' ? 'bg-mist py-8 sm:py-10' : 'bg-white py-8 sm:py-10'}
    >
      <div className="container-page">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 id={`${id}-heading`} className="text-lg font-bold tracking-tight text-ink sm:text-xl">
              {title}
            </h2>
            {subtitle && <p className="mt-1 text-xs text-ink-mute sm:text-sm">{subtitle}</p>}
          </div>
          {href && (
            <Link
              href={href}
              className="shrink-0 text-xs font-semibold text-brand-700 hover:underline sm:text-sm"
            >
              {hrefLabel} →
            </Link>
          )}
        </div>

        {products.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-line bg-white px-4 py-8 text-center text-sm text-ink-mute">
            {emptyText}
          </p>
        ) : (
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            {products.slice(0, 4).map((product) => (
              <li key={product.id}>
                <HomeProductCard product={product} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
