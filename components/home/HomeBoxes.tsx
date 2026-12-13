import Image from 'next/image';
import Link from 'next/link';
import { discountPercent, formatPrice, primaryImage } from '@/lib/utils';
import type { ProductWithRelations } from '@/lib/types';

export interface HomeBox {
  id: string;
  title: string;
  href: string;
  hrefLabel: string;
  products: ProductWithRelations[];
  emptyText?: string;
}

/**
 * Amazon-style homepage grid: four square boxes per row, each box holding a
 * short title and a 2×2 grid of four product cards, with a "see more" link at
 * the bottom. Eight boxes give two even rows; every box keeps the same square
 * footprint so the page stays symmetrical even when a shelf is short.
 */
export function HomeBoxes({ boxes }: { boxes: HomeBox[] }) {
  return (
    <section aria-label="Featured product shelves" className="bg-mist py-6 sm:py-10">
      <div className="container-page">
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          {boxes.map((box) => (
            <li key={box.id} className="flex">
              <HomeBoxCard box={box} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function HomeBoxCard({ box }: { box: HomeBox }) {
  const headingId = `${box.id}-heading`;
  const visible = box.products.slice(0, 4);
  const fillers = Math.max(0, 4 - visible.length);

  return (
    <article
      aria-labelledby={headingId}
      className="flex aspect-square w-full flex-col overflow-hidden rounded-2xl border border-line bg-white p-3 shadow-[0_1px_2px_rgba(17,24,39,0.04)] sm:p-4"
    >
      <h2
        id={headingId}
        className="line-clamp-1 text-sm font-bold tracking-tight text-ink sm:text-[15px]"
      >
        {box.title}
      </h2>

      {visible.length === 0 ? (
        <p className="m-auto max-w-[16rem] px-2 text-center text-xs leading-relaxed text-ink-mute">
          {box.emptyText ?? 'New listings land here as soon as they are approved.'}
        </p>
      ) : (
        <ul className="mt-2 grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-2">
          {visible.map((product) => (
            <li key={product.id} className="min-h-0">
              <MiniProductCard product={product} />
            </li>
          ))}
          {Array.from({ length: fillers }).map((_, index) => (
            <li key={`filler-${index}`} className="min-h-0">
              <BoxFiller href={box.href} label={box.hrefLabel} />
            </li>
          ))}
        </ul>
      )}

      <Link
        href={box.href}
        className="mt-2 shrink-0 text-[11px] font-semibold text-brand-700 hover:underline sm:text-xs"
      >
        {box.hrefLabel} →
      </Link>
    </article>
  );
}

/** One of the four cards inside a box — image, one-line name and price. */
function MiniProductCard({ product }: { product: ProductWithRelations }) {
  const image = primaryImage(product.images);
  const mrp = product.mrp ? Number(product.mrp) : null;
  const off = discountPercent(Number(product.price), mrp);
  const href = `/product/${product.slug}`;

  return (
    <Link href={href} className="group flex h-full min-h-0 flex-col">
      <span className="relative min-h-0 flex-1 overflow-hidden rounded-xl bg-mist">
        {image ? (
          <Image
            src={image}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 45vw, (max-width: 1280px) 22vw, 12vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.05]"
          />
        ) : (
          <span className="grid h-full place-items-center text-2xl text-stone-300" aria-hidden>
            🛍️
          </span>
        )}

        {off > 0 && (
          <span className="absolute left-1 top-1 rounded bg-gold-500 px-1 py-0.5 text-[9px] font-bold text-ink shadow-sm">
            {off}% off
          </span>
        )}
      </span>

      <span className="mt-1 line-clamp-1 text-[11px] font-medium leading-tight text-ink group-hover:text-brand-700">
        {product.name}
      </span>
      <span className="text-[11px] font-bold leading-tight text-ink">
        {formatPrice(product.price)}
      </span>
    </Link>
  );
}

/**
 * Keeps a box visually full when a shelf has fewer than four listings, so the
 * square boxes stay symmetrical across the row.
 */
function BoxFiller({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="flex h-full min-h-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line bg-mist text-center transition-colors hover:border-brand-300 hover:bg-brand-50"
    >
      <span aria-hidden className="text-lg font-bold leading-none text-brand-400">
        +
      </span>
      <span className="px-1 text-[10px] font-semibold leading-tight text-ink-mute">{label}</span>
    </Link>
  );
}
