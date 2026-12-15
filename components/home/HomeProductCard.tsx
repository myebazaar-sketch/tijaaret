import Image from 'next/image';
import Link from 'next/link';
import { discountPercent, formatPrice, preparationTimeLabel, primaryImage } from '@/lib/utils';
import type { ProductWithRelations } from '@/lib/types';

/**
 * Homepage product card — built for a strict 4-up row.
 * Price first, a clear discount flag, and only the facts a shopper scans.
 */
export function HomeProductCard({ product }: { product: ProductWithRelations }) {
  const image = primaryImage(product.images);
  const mrp = product.mrp ? Number(product.mrp) : null;
  const off = discountPercent(Number(product.price), mrp);
  const ratingCount = product.rating_count ?? 0;
  const ratingAverage = product.rating_average ?? 0;
  const prep = preparationTimeLabel(product.preparation_days);
  const outOfStock = product.stock <= 0;
  const href = `/product/${product.slug}`;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white transition-all hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-md">
      <Link href={href} className="relative block aspect-[4/3] overflow-hidden bg-mist">
        {image ? (
          <Image
            src={image}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-contain p-2"
          />
        ) : (
          <span className="grid h-full place-items-center text-4xl text-stone-300" aria-hidden>
            🛍️
          </span>
        )}

        {off > 0 && (
          <span className="absolute left-2 top-2 rounded-full bg-gold-500 px-2 py-0.5 text-[10px] font-bold text-ink shadow-sm">
            {off}% OFF
          </span>
        )}

        {outOfStock && (
          <span className="absolute right-2 top-2 rounded-full bg-stone-900/80 px-2 py-0.5 text-[10px] font-semibold text-white">
            Out of stock
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-3">
        {product.seller && (
          <p className="truncate text-[11px] font-medium uppercase tracking-wide text-ink-mute">
            {product.seller.store_name}
          </p>
        )}

        <h3 className="mt-0.5 line-clamp-2 text-[13px] font-semibold leading-snug text-ink">
          <Link href={href} className="hover:text-brand-700">
            {product.name}
          </Link>
        </h3>

        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-base font-bold text-ink">{formatPrice(product.price)}</span>
          {mrp && mrp > Number(product.price) && (
            <span className="text-xs text-ink-mute line-through">{formatPrice(mrp)}</span>
          )}
        </div>

        <div className="mt-1.5 flex min-h-[16px] flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ink-mute">
          {ratingCount > 0 ? (
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="text-gold-500" aria-hidden>
                ★
              </span>
              <span className="font-semibold text-ink-soft">{ratingAverage.toFixed(1)}</span>
              <span>({ratingCount})</span>
            </span>
          ) : (
            <span className="whitespace-nowrap">New arrival</span>
          )}
          {prep && (
            <span className="ml-auto inline-flex items-center gap-1 whitespace-nowrap font-medium text-brand-700">
              <span aria-hidden>⏱</span>
              {prep}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
