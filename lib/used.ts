/**
 * Used-items marketplace helpers (client-safe: no Supabase imports).
 *
 * Used listings are OLX-style: local pickup only, no cart, and buyers talk to
 * the seller through the comment thread. Everything that decides *visibility*
 * still lives in the database; this file only shapes labels and URLs.
 */

import type { ItemCondition, Seller } from './types';

export const USED_ITEMS_PATH = '/used';

/** Human label for the condition marker. */
export function conditionLabel(condition: ItemCondition | null | undefined): string {
  return condition === 'used' ? 'Used' : 'New';
}

/**
 * A seller must have a pickup address on file before listing a used item —
 * there is no shipping fallback for second-hand goods.
 */
export function sellerHasListingAddress(
  seller: Pick<Seller, 'default_local_address' | 'default_city' | 'city'> | null | undefined,
): boolean {
  if (!seller) return false;
  const address = (seller.default_local_address ?? '').trim();
  const city = (seller.default_city ?? seller.city ?? '').trim();
  return address.length > 0 && city.length > 0;
}

export interface UsedFilters {
  category: string;
  city: string;
  q: string;
}

/** Reads + sanitises the /used query string. */
export function readUsedFilters(input: {
  category?: string | string[];
  city?: string | string[];
  q?: string | string[];
}): UsedFilters {
  return {
    category: firstParam(input.category).toLowerCase().slice(0, 80),
    city: firstParam(input.city).trim().slice(0, 60),
    q: firstParam(input.q).replace(/\s+/g, ' ').trim().slice(0, 80),
  };
}

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

/** Builds a /used URL, dropping empty filters. */
export function usedItemsHref(filters: Partial<UsedFilters>): string {
  const params = new URLSearchParams();
  if (filters.category) params.set('category', filters.category);
  if (filters.city) params.set('city', filters.city);
  if (filters.q) params.set('q', filters.q);
  const query = params.toString();
  return query ? `${USED_ITEMS_PATH}?${query}` : USED_ITEMS_PATH;
}

/** "Posted 3 days ago" — used listings care about freshness more than new stock. */
export function postedLabel(createdAt: string): string {
  const created = new Date(createdAt).getTime();
  if (!Number.isFinite(created)) return '';

  const days = Math.floor((Date.now() - created) / (1000 * 60 * 60 * 24));
  if (days <= 0) return 'Posted today';
  if (days === 1) return 'Posted yesterday';
  if (days < 30) return `Posted ${days} days ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `Posted ${months} ${months === 1 ? 'month' : 'months'} ago`;
  const years = Math.floor(months / 12);
  return `Posted ${years} ${years === 1 ? 'year' : 'years'} ago`;
}
