import Image from 'next/image';
import Link from 'next/link';
import { formatPrice, primaryImage } from '@/lib/utils';
import { postedLabel } from '@/lib/used';
import { youtubeThumbnailUrl } from '@/lib/youtube';
import type { ProductWithRelations } from '@/lib/types';

/**
 * OLX-style card for the /used grid — but in the Tijaaret palette.
 * Price first (that is what a second-hand shopper scans), then the title,
 * then where the item is.
 */
export function UsedItemCard({ product }: { product: ProductWithRelations }) {
  const image = primaryImage(product.images) ?? youtubeThumbnailUrl(product.video_url);
  const href = `/product/${product.slug}`;
  const city = product.local_city ?? product.seller?.city ?? '';

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-stone-200 bg-white transition-shadow hover:shadow-md">
      <Link href={href} className="relative block aspect-[4/3] overflow-hidden bg-stone-100">
        {image ? (
          <Image
            src={image}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <span className="grid h-full place-items-center text-4xl text-stone-300" aria-hidden>
            🏷️
          </span>
        )}
        <span className="badge absolute left-2 top-2 bg-gold-500 text-ink">Used</span>
      </Link>

      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="text-base font-bold leading-tight text-ink">{formatPrice(product.price)}</p>

        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-ink-soft">
          <Link href={href} className="hover:text-brand-700">
            {product.name}
          </Link>
        </h3>

        {product.condition_note && (
          <p className="line-clamp-1 text-xs text-ink-mute">{product.condition_note}</p>
        )}

        <div className="mt-auto flex items-center justify-between gap-2 pt-2 text-[11px] text-ink-mute">
          <span className="inline-flex min-w-0 items-center gap-1">
            <span aria-hidden>📍</span>
            <span className="truncate">{city || 'India'}</span>
          </span>
          <span className="shrink-0">{postedLabel(product.created_at)}</span>
        </div>
      </div>
    </article>
  );
}
