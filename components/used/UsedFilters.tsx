import Link from 'next/link';
import { usedItemsHref, type UsedFilters } from '@/lib/used';

export interface UsedFilterCategory {
  name: string;
  slug: string;
  count: number;
}

/**
 * Left rail of /used: search, categories (only shelves that actually have
 * live used listings) and seller cities. Plain links — no client JS needed,
 * and every state is a crawlable URL.
 */
export function UsedFilters({
  filters,
  categories,
  cities,
}: {
  filters: UsedFilters;
  categories: UsedFilterCategory[];
  cities: string[];
}) {
  const hasFilters = Boolean(filters.category || filters.city || filters.q);

  return (
    <div className="space-y-5">
      <form action="/used" method="get" className="card p-4">
        <label htmlFor="used-search" className="label">
          Search used items
        </label>
        <input
          id="used-search"
          type="search"
          name="q"
          defaultValue={filters.q}
          placeholder="e.g. sofa, iPhone, bicycle"
          className="input"
        />
        {filters.category && <input type="hidden" name="category" value={filters.category} />}
        {filters.city && <input type="hidden" name="city" value={filters.city} />}
        <button type="submit" className="btn-primary mt-3 w-full">
          Search
        </button>
        {hasFilters && (
          <Link
            href={usedItemsHref({})}
            className="mt-3 block text-center text-xs font-medium text-ink-mute hover:text-brand-700"
          >
            Clear filters
          </Link>
        )}
      </form>

      <nav aria-label="Used item categories" className="card p-4">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-mute">Categories</h2>
        <ul className="mt-3 space-y-1">
          <li>
            <Link
              href={usedItemsHref({ city: filters.city, q: filters.q })}
              aria-current={!filters.category ? 'page' : undefined}
              className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-sm ${
                !filters.category
                  ? 'bg-brand-50 font-semibold text-brand-800'
                  : 'text-ink-soft hover:bg-stone-50 hover:text-brand-700'
              }`}
            >
              All used items
            </Link>
          </li>
          {categories.map((category) => {
            const active = filters.category === category.slug;
            return (
              <li key={category.slug}>
                <Link
                  href={usedItemsHref({
                    category: category.slug,
                    city: filters.city,
                    q: filters.q,
                  })}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center justify-between rounded-lg px-2 py-1.5 text-sm ${
                    active
                      ? 'bg-brand-50 font-semibold text-brand-800'
                      : 'text-ink-soft hover:bg-stone-50 hover:text-brand-700'
                  }`}
                >
                  <span className="truncate">{category.name}</span>
                  <span className="ml-2 shrink-0 text-xs text-ink-mute">{category.count}</span>
                </Link>
              </li>
            );
          })}
          {categories.length === 0 && (
            <li className="px-2 py-1.5 text-xs text-ink-mute">No used listings yet.</li>
          )}
        </ul>
      </nav>

      <nav aria-label="Seller cities" className="card p-4">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
          Seller city
        </h2>
        <ul className="mt-3 space-y-1">
          <li>
            <Link
              href={usedItemsHref({ category: filters.category, q: filters.q })}
              aria-current={!filters.city ? 'page' : undefined}
              className={`block rounded-lg px-2 py-1.5 text-sm ${
                !filters.city
                  ? 'bg-brand-50 font-semibold text-brand-800'
                  : 'text-ink-soft hover:bg-stone-50 hover:text-brand-700'
              }`}
            >
              All cities
            </Link>
          </li>
          {cities.map((city) => {
            const active = filters.city.toLowerCase() === city.toLowerCase();
            return (
              <li key={city}>
                <Link
                  href={usedItemsHref({
                    category: filters.category,
                    city,
                    q: filters.q,
                  })}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm ${
                    active
                      ? 'bg-brand-50 font-semibold text-brand-800'
                      : 'text-ink-soft hover:bg-stone-50 hover:text-brand-700'
                  }`}
                >
                  <span aria-hidden className="text-xs">
                    📍
                  </span>
                  <span className="truncate">{city}</span>
                </Link>
              </li>
            );
          })}
          {cities.length === 0 && (
            <li className="px-2 py-1.5 text-xs text-ink-mute">No cities yet.</li>
          )}
        </ul>
      </nav>

      <div className="rounded-xl border border-brand-200 bg-brand-50 p-4 text-xs leading-relaxed text-brand-800">
        <p className="font-semibold">Buying second-hand safely</p>
        <p className="mt-1 text-brand-700">
          Meet in a public place, inspect the item before paying, and never send an advance to a
          stranger. Food, medicine and health-care products are never listed here.
        </p>
      </div>
    </div>
  );
}
