'use client';

import Link from 'next/link';
import { useState } from 'react';
import { HomeProductCard } from '@/components/home/HomeProductCard';
import type { ProductWithRelations } from '@/lib/types';

/**
 * Category browser: a plain text list on the left, products on the right.
 *
 * All products arrive with the page (one query, ISR-cached), so switching a
 * shelf is instant and stays on the homepage — no navigation, no fetch. The
 * default "All products" view is a shuffled mix across every shelf.
 */

export interface BrowseCategory {
  id: string;
  name: string;
  slug: string;
  products: ProductWithRelations[];
}

function ListButton({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-3 py-2 text-left text-[13px] transition-colors lg:rounded-none lg:border-l-2 lg:px-3 lg:py-2.5 lg:text-sm ${
        active
          ? 'bg-brand-50 font-semibold text-brand-800 lg:border-brand-600'
          : 'text-ink-soft hover:bg-mist hover:text-brand-700 lg:border-transparent'
      }`}
    >
      <span className="truncate">{label}</span>
      <span className={`ml-auto shrink-0 pl-2 text-[11px] ${active ? 'text-brand-700' : 'text-ink-mute'}`}>
        {count}
      </span>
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
  const products = active ? active.products : pool;

  if (shelves.length === 0 && pool.length === 0) return null;

  return (
    <section aria-labelledby="browse-heading" className="bg-white py-7 sm:py-10">
      <div className="container-page">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="browse-heading" className="text-lg font-bold tracking-tight text-ink sm:text-xl">
              Browse by category
            </h2>
            <p className="mt-1 text-xs text-ink-mute sm:text-sm">
              Category chuniye — products yahin update ho jayenge.
            </p>
          </div>

          {active ? (
            <Link
              href={`/category/${active.slug}`}
              className="shrink-0 text-xs font-semibold text-brand-700 hover:underline sm:text-sm"
            >
              View all in {active.name} →
            </Link>
          ) : (
            <Link
              href="/categories"
              className="shrink-0 text-xs font-semibold text-brand-700 hover:underline sm:text-sm"
            >
              All categories →
            </Link>
          )}
        </div>

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-8">
          <nav aria-label="Browse categories" className="min-w-0">
            <ul className="no-scrollbar -mx-4 flex w-[calc(100%+2rem)] gap-1.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:block lg:w-full lg:overflow-visible lg:px-0 lg:pb-0">
              <li>
                <ListButton
                  label="All products"
                  count={pool.length}
                  active={activeId === 'all'}
                  onClick={() => setActiveId('all')}
                />
              </li>
              {shelves.map((shelf) => (
                <li key={shelf.id}>
                  <ListButton
                    label={shelf.name}
                    count={shelf.products.length}
                    active={shelf.id === activeId}
                    onClick={() => setActiveId(shelf.id)}
                  />
                </li>
              ))}
            </ul>
          </nav>

          <div>
            <p role="status" aria-live="polite" className="sr-only">
              {active
                ? `${active.name}: ${products.length} products shown`
                : `All products: ${products.length} products shown`}
            </p>

            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
              {products.map((product) => (
                <li key={product.id}>
                  <HomeProductCard product={product} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
