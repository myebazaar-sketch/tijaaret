import Image from 'next/image';
import Link from 'next/link';
import { formatPrice, primaryImage } from '@/lib/utils';
import type { ProductWithRelations } from '@/lib/types';

/**
 * Eight listings, two columns on phones. Cards stay flat — a hairline border
 * and a hover tint instead of shadows — so the grid reads calmly.
 */

function Stars({ value, count }: { value: number; count: number }) {
  const filled = Math.max(0, Math.min(5, Math.round(value)));

  return (
    <span className="flex items-center gap-1 text-[11px] leading-none">
      <span aria-hidden className="tracking-tight">
        <span className="text-gold-500">{'★'.repeat(filled)}</span>
        <span className="text-stone-300">{'★'.repeat(5 - filled)}</span>
      </span>
      <span className="text-ink-mute">
        {value.toFixed(1)}
        {count > 0 ? ` (${count})` : ''}
      </span>
      <span className="sr-only">
        {`Rated ${value.toFixed(1)} out of 5 from ${count} review${count === 1 ? '' : 's'}`}
      </span>
    </span>
  );
}

function TrendingCard({ product }: { product: ProductWithRelations }) {
  const image = primaryImage(product.images);
  const mrp = product.mrp ? Number(product.mrp) : null;
  const ratingCount = product.rating_count ?? 0;
  const ratingAverage = product.rating_average ?? 0;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-line bg-white transition-colors hover:border-brand-200">
      <Link
        href={`/product/${product.slug}`}
        className="relative block aspect-square overflow-hidden bg-mist"
      >
        {image ? (
          <Image
            src={image}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <span className="grid h-full place-items-center text-3xl text-stone-300" aria-hidden>
            🛍️
          </span>
        )}

        {product.is_halal && (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border border-brand-100 bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700">
            <svg aria-hidden viewBox="0 0 24 24" fill="currentColor" className="h-2.5 w-2.5">
              <path d="M15.6 2.4a9.6 9.6 0 1 0 6 17.2 8 8 0 0 1-6-17.2Z" />
            </svg>
            Halal Certified
          </span>
        )}

        {product.stock <= 0 && (
          <span className="absolute right-2 top-2 rounded-full bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold text-ink-soft">
            Out of stock
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col gap-1 p-2.5 sm:p-3">
        <h3 className="line-clamp-2 text-[13px] font-medium leading-snug text-ink">
          <Link href={`/product/${product.slug}`} className="hover:text-brand-700">
            {product.name}
          </Link>
        </h3>

        {product.seller && (
          <p className="truncate text-[11px] text-ink-mute">{product.seller.store_name}</p>
        )}

        <div className="mt-auto pt-1.5">
          <p className="flex items-baseline gap-1.5">
            <span className="text-sm font-bold text-ink sm:text-base">
              {formatPrice(product.price)}
            </span>
            {mrp && mrp > Number(product.price) && (
              <span className="text-[11px] text-ink-mute line-through">{formatPrice(mrp)}</span>
            )}
          </p>
          <div className="mt-1">
            {ratingCount > 0 ? (
              <Stars value={ratingAverage} count={ratingCount} />
            ) : (
              <span className="text-[11px] text-ink-mute">New arrival</span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export function TrendingProducts({ products }: { products: ProductWithRelations[] }) {
  return (
    <section aria-labelledby="trending-heading" className="bg-mist py-7 sm:py-9">
      <div className="container-page">
        <div className="flex items-end justify-between gap-4">
          <h2
            id="trending-heading"
            className="text-lg font-bold tracking-tight text-ink sm:text-xl"
          >
            Trending Today
          </h2>
          <Link
            href="/search"
            className="shrink-0 text-xs font-semibold text-brand-700 hover:underline sm:text-sm"
          >
            View All →
          </Link>
        </div>

        {products.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-line bg-white px-4 py-8 text-center text-sm text-ink-mute">
            New listings appear here as soon as a seller publishes and a reviewer approves them.
          </p>
        ) : (
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {products.map((product) => (
              <li key={product.id}>
                <TrendingCard product={product} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
