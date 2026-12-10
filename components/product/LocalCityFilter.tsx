'use client';

/**
 * "Local Only" filter for the category and search listings.
 *
 * Purely a URL control: `?local=1&city=Gurugram` is what the Server Component
 * reads, which keeps the filtering server-side and the page indexable.
 */

import { useEffect, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { LOCAL_CITIES } from '@/lib/local';

export function LocalCityFilter() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  const activeCity = searchParams.get('city') ?? '';
  const urlEnabled = searchParams.get('local') === '1' && activeCity !== '';

  const [enabled, setEnabled] = useState(urlEnabled);
  const [city, setCity] = useState(activeCity || LOCAL_CITIES[0]);

  // Keep the controls in sync when the header search (or a link) changes the URL.
  useEffect(() => {
    setEnabled(searchParams.get('local') === '1');
    setCity(searchParams.get('city') || LOCAL_CITIES[0]);
  }, [searchParams]);

  function apply(nextEnabled: boolean, nextCity: string) {
    const params = new URLSearchParams(searchParams.toString());

    if (nextEnabled && nextCity) {
      params.set('local', '1');
      params.set('city', nextCity);
    } else {
      params.delete('local');
      params.delete('city');
    }

    const query = params.toString();
    startTransition(() => {
      router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
    });
  }

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <label className="flex items-center gap-2 text-sm font-medium text-ink">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => {
              const next = event.target.checked;
              setEnabled(next);
              apply(next, city);
            }}
            className="h-4 w-4 rounded border-stone-300 text-brand-600"
          />
          Local Only — Show shops in my city
        </label>

        <div className="flex items-center gap-2">
          <label htmlFor="local-city" className="text-xs font-medium text-ink-mute">
            City
          </label>
          <select
            id="local-city"
            value={city}
            onChange={(event) => {
              const next = event.target.value;
              setCity(next);
              // Choosing a city is the same intent as ticking the box.
              setEnabled(true);
              apply(true, next);
            }}
            className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-ink focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
          >
            {LOCAL_CITIES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>

        {(enabled || urlEnabled) && (
          <button
            type="button"
            onClick={() => {
              setEnabled(false);
              apply(false, city);
            }}
            className="text-xs font-medium text-brand-700 hover:underline"
          >
            Clear filter
          </button>
        )}

        {pending && <span className="text-xs text-ink-mute">Updating…</span>}
      </div>

      {enabled && (
        <p className="mt-2 text-xs text-ink-mute">
          Showing shops that offer pickup or local delivery in {city}.
        </p>
      )}
    </div>
  );
}
