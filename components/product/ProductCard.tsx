import Image from 'next/image';
import Link from 'next/link';
import { discountPercent, formatPrice, preparationTimeLabel, primaryImage } from '@/lib/utils';
import { youtubeThumbnailUrl } from '@/lib/youtube';
import { ProductBadges } from '@/components/product/ProductBadges';
import type { ProductWithRelations } from '@/lib/types';

/**
 * Server-rendered product card.
 * The whole card is one <a>, which is friendlier for crawlers than nested links.
 */
export function ProductCard({ product }: { product: ProductWithRelations }) {
  const videoThumbnail = youtubeThumbnailUrl(product.video_url);
  const image = primaryImage(product.images) ?? videoThumbnail;
  const href = `/product/${product.slug}`;
  const off = discountPercent(Number(product.price), product.mrp ? Number(product.mrp) : null);
  const outOfStock = product.stock <= 0;
  const preparationLabel = preparationTimeLabel(product.preparation_days);

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-stone-200 bg-white transition-shadow hover:shadow-md">
      <Link href={href} className="relative block aspect-square overflow-hidden bg-stone-100">
        {image ? (
          <Image
            src={image}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <span className="grid h-full place-items-center text-3xl text-stone-300" aria-hidden>
            🛍️
          </span>
        )}

        {off > 0 && (
          <span className="badge absolute left-2 top-2 bg-brand-600 text-white">{off}% off</span>
        )}
        {outOfStock && (
          <span className="badge absolute right-2 top-2 bg-stone-800/85 text-white">
            Out of stock
          </span>
        )}
        {videoThumbnail && (
          <span className="badge absolute bottom-2 left-2 gap-1 bg-black/70 text-white">
            <span aria-hidden>▶</span> Video
          </span>
        )}
        {(product.rating_count ?? 0) > 0 && (
          <span
            className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-ink shadow-sm"
            aria-label={`Rated ${(product.rating_average ?? 0).toFixed(1)} out of 5 from ${
              product.rating_count
            } review${product.rating_count === 1 ? '' : 's'}`}
          >
            <span className="text-gold-500" aria-hidden>
              ★
            </span>
            {(product.rating_average ?? 0).toFixed(1)}
            <span className="font-normal text-ink-mute">({product.rating_count})</span>
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col gap-1 p-3">
        {product.seller && (
          <Link
            href={`/seller/${product.seller.store_slug}`}
            className="truncate text-xs text-ink-mute hover:text-brand-700"
          >
            {product.seller.store_name}
          </Link>
        )}

        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-ink">
          <Link href={href} className="hover:text-brand-700">
            {product.name}
          </Link>
        </h3>

        <div className="mt-1.5">
          <ProductBadges
            isVeg={product.is_veg}
            isHalal={product.is_halal}
            isAlcoholFree={false}
            certificationNote={null}
          />
        </div>

        <div className="mt-auto flex items-baseline gap-2 pt-2">
          <span className="text-base font-bold text-ink">{formatPrice(product.price)}</span>
          {product.mrp && Number(product.mrp) > Number(product.price) && (
            <span className="text-xs text-ink-mute line-through">{formatPrice(product.mrp)}</span>
          )}
        </div>

        {preparationLabel && (
          <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700">
            <span aria-hidden>⏱</span>
            {preparationLabel}
          </p>
        )}
      </div>
    </article>
  );
}
