'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { HomeProductCard } from '@/components/home/HomeProductCard';
import type { ProductWithRelations } from '@/lib/types';

/**
 * Graphical category browser.
 *
 * All products arrive with the page (one query, ISR-cached), so switching a
 * shelf is instant and stays on the homepage — no navigation, no fetch. The
 * default "All products" view is a shuffled mix across every shelf.
 */

export interface BrowseCategory {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  image?: string | null;
  products: ProductWithRelations[];
}

const CATEGORY_ICONS: Record<string, string> = {
  'attars-fragrance': '✨',
  'dates-dry-fruits': '🌰',
  'halal-foods': '🍲',
  'modest-wear': '👗',
  'grocery-staples': '🛒',
  'beauty-personal-care': '🧴',
  'home-kitchen': '🏠',
  electronics: '🎧',
  'prayer-essentials': '🕌',
  'islamic-books-learning': '📖',
  footwear: '👟',
  'mobiles-accessories': '📱',
  fashion: '👜',
  grocery: '🥬',
};

/** Literal Tailwind classes so the JIT includes every theme. */
const TILE_THEMES = [
  'from-amber-100 to-orange-50 text-amber-700',
  'from-rose-100 to-pink-50 text-rose-700',
  'from-emerald-100 to-teal-50 text-emerald-700',
  'from-sky-100 to-blue-50 text-sky-700',
  'from-violet-100 to-purple-50 text-violet-700',
  'from-lime-100 to-green-50 text-lime-700',
  'from-cyan-100 to-teal-50 text-cyan-700',
  'from-fuchsia-100 to-pink-50 text-fuchsia-700',
];

function iconFor(slug: string): string {
  return CATEGORY_ICONS[slug] ?? '🛍️';
}

function themeFor(index: number): string {
  return TILE_THEMES[index % TILE_THEMES.length] ?? 'from-amber-100 to-orange-50 text-amber-700';
}

function usableImage(src: string | null | undefined): string | null {
  if (!src) return null;
  return src.startsWith('http://') || src.startsWith('https://') || src.startsWith('/') ? src : null;
}

function CategoryTile({
  label,
  count,
  active,
  icon,
  image,
  theme,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  icon: string;
  image: string | null;
  theme: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`group relative flex min-w-[148px] snap-start flex-col items-start gap-3 overflow-hidden rounded-2xl border p-4 text-left transition-all duration-200 sm:min-w-[164px] ${
        active
          ? '-translate-y-0.5 border-transparent bg-gradient-to-br from-brand-600 to-brand-700 text-white shadow-lg shadow-brand-900/20'
          : 'border-line bg-white hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-md'
      }`}
    >
      <span
        className={`relative grid h-11 w-11 place-items-center overflow-hidden rounded-2xl ${
          active
            ? 'bg-white/15 ring-1 ring-white/25'
            : `bg-gradient-to-br ${theme} ring-1 ring-black/5`
        }`}
      >
        {image ? (
          <Image src={image} alt="" fill sizes="44px" className="object-cover" />
        ) : (
          <span className="text-xl leading-none" aria-hidden>
            {icon}
          </span>
        )}
      </span>

      <span className="w-full">
        <span
          className={`block truncate text-[13px] font-bold ${
            active ? 'text-white' : 'text-ink group-hover:text-brand-700'
          }`}
        >
          {label}
        </span>
        <span className={`mt-0.5 block text-[11px] ${active ? 'text-white/80' : 'text-ink-mute'}`}>
          {count} {count === 1 ? 'product' : 'products'}
        </span>
      </span>

      {active && (
        <span className="absolute right-3 top-3 h-2 w-2 rounded-full bg-gold-300 shadow-sm" aria-hidden />
      )}
    </button>
  );
}

export function BrowseByCategory({
  shelves,
  pool,
}: {
  shelves: BrowseCategory[];
  pool: ProductWithRelations[];
}) {
  const [activeId, setActiveId] = useState('all');
  const active = shelves.find((shelf) => shelf.id === activeId) ?? null;
  const activeIndex = active ? shelves.findIndex((shelf) => shelf.id === active.id) : -1;
  const products = active ? active.products : pool;

  if (shelves.length === 0 && pool.length === 0) return null;

  const activeImage = usableImage(active?.image);

  return (
    <section
      aria-labelledby="browse-heading"
      className="relative overflow-hidden bg-gradient-to-b from-mist via-white to-mist py-10 sm:py-14"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -left-24 top-8 h-64 w-64 rounded-full bg-brand-100/50 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 bottom-0 h-72 w-72 rounded-full bg-gold-100/60 blur-3xl"
      />

      <div className="container-page relative">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-white/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-brand-700 shadow-sm backdrop-blur">
              <span aria-hidden>✦</span> Explore the marketplace
            </span>
            <h2 id="browse-heading" className="mt-3 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Browse by category
            </h2>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-ink-mute">
              Apni pasand ka shelf chuniye — products turant yahin update ho jayenge.
            </p>
          </div>

          <Link
            href="/categories"
            className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-ink-soft shadow-sm transition-colors hover:border-brand-300 hover:text-brand-700 sm:text-sm"
          >
            All categories <span aria-hidden>→</span>
          </Link>
        </div>

        {/* ----------------------- Category tile rail ----------------------- */}
        <nav aria-label="Browse categories" className="mt-6 min-w-0">
          <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
            <li className="flex">
              <CategoryTile
                label="All products"
                count={pool.length}
                active={activeId === 'all'}
                icon="✨"
                image={null}
                theme="from-gold-100 to-amber-50 text-gold-700"
                onClick={() => setActiveId('all')}
              />
            </li>
            {shelves.map((shelf, index) => (
              <li key={shelf.id} className="flex">
                <CategoryTile
                  label={shelf.name}
                  count={shelf.products.length}
                  active={shelf.id === activeId}
                  icon={iconFor(shelf.slug)}
                  image={usableImage(shelf.image)}
                  theme={themeFor(index)}
                  onClick={() => setActiveId(shelf.id)}
                />
              </li>
            ))}
          </ul>
        </nav>

        {/* ---------------------- Active shelf + grid ----------------------- */}
        <div className="mt-5 overflow-hidden rounded-3xl border border-line bg-white/85 p-3 shadow-sm backdrop-blur sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1 pb-4">
            <div className="flex min-w-0 items-center gap-3">
              <span
                className={`relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-2xl ring-1 ring-black/5 ${
                  active
                    ? `bg-gradient-to-br ${themeFor(activeIndex)}`
                    : 'bg-gradient-to-br from-gold-100 to-amber-50 text-gold-700'
                }`}
              >
                {activeImage ? (
                  <Image src={activeImage} alt="" fill sizes="44px" className="object-cover" />
                ) : (
                  <span className="text-xl leading-none" aria-hidden>
                    {active ? iconFor(active.slug) : '✨'}
                  </span>
                )}
              </span>

              <div className="min-w-0">
                <h3 className="truncate text-base font-bold tracking-tight text-ink sm:text-lg">
                  {active ? active.name : 'All products'}
                </h3>
                <p className="line-clamp-1 text-xs text-ink-mute sm:text-[13px]">
                  {active?.description?.trim() ||
                    (active
                      ? `${products.length} hand-picked product${products.length === 1 ? '' : 's'} in this category.`
                      : 'Hand-picked products from every verified store on Tijaaret.')}
                </p>
              </div>
            </div>

            {active ? (
              <Link
                href={`/category/${active.slug}`}
                className="shrink-0 rounded-full bg-brand-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-700"
              >
                View all in {active.name} →
              </Link>
            ) : (
              <Link
                href="/search"
                className="shrink-0 rounded-full border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-ink-soft transition-colors hover:border-brand-300 hover:text-brand-700"
              >
                Explore all →
              </Link>
            )}
          </div>

          <p role="status" aria-live="polite" className="sr-only">
            {active
              ? `${active.name}: ${products.length} products shown`
              : `All products: ${products.length} products shown`}
          </p>

          <ul key={activeId} className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {products.map((product) => (
              <li key={product.id}>
                <HomeProductCard product={product} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
