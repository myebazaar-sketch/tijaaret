/**
 * Seller (store) queries.
 *
 * RLS guarantees that the anonymous client can only read approved stores, so
 * unapproved stores are invisible to the public and to search engines.
 */

import { getPublicClientOrNull, type DbClient } from '@/lib/supabaseServer';
import { cityAliases } from '@/lib/local';
import type { PublicSeller, Seller } from '@/lib/types';

const PUBLIC_SELLER_COLUMNS =
  'id, store_name, store_slug, description, logo, banner, city, state, rating, is_approved, created_at';

export async function getSellerBySlug(storeSlug: string): Promise<PublicSeller | null> {
  const db = getPublicClientOrNull();
  if (!db) return null;

  const { data, error } = await db
    .from('sellers')
    .select(PUBLIC_SELLER_COLUMNS)
    .eq('store_slug', storeSlug)
    .eq('is_approved', true)
    .maybeSingle();

  if (error) {
    console.error('[sellers.getSellerBySlug]', error.message);
    return null;
  }
  return (data as PublicSeller | null) ?? null;
}

export async function listApprovedSellers(limit = 12): Promise<PublicSeller[]> {
  const db = getPublicClientOrNull();
  if (!db) return [];

  const { data, error } = await db
    .from('sellers')
    .select(PUBLIC_SELLER_COLUMNS)
    .eq('is_approved', true)
    .order('rating', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('[sellers.listApprovedSellers]', error.message);
    return [];
  }
  return (data ?? []) as PublicSeller[];
}

/**
 * Approved stores that sell in a city — used by /city/[city].
 *
 * A store counts as local when its registered city (or its default local city)
 * matches. The value is sanitised because PostgREST's `or()` filter separates
 * conditions with commas and uses parentheses for grouping.
 */
export async function listLocalSellers(city: string, limit = 12): Promise<PublicSeller[]> {
  const db = getPublicClientOrNull();
  if (!db || !city.trim()) return [];

  // "Gurgaon" and "Gurugram" must resolve to the same stores.
  const conditions = cityAliases(city)
    .map((name) => name.replace(/[%,()*\\:"]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .flatMap((name) => [`city.ilike.${name}`, `default_city.ilike.${name}`]);
  if (conditions.length === 0) return [];

  const { data, error } = await db
    .from('sellers')
    .select(PUBLIC_SELLER_COLUMNS)
    .eq('is_approved', true)
    .or(conditions.join(','))
    .order('rating', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('[sellers.listLocalSellers]', error.message);
    return [];
  }
  return (data ?? []) as PublicSeller[];
}

/** Slug list for `app/sitemap.ts`. */
export async function getSellerSlugs(
  limit = 5000,
): Promise<{ store_slug: string; updated_at: string }[]> {  const db = getPublicClientOrNull();
  if (!db) return [];

  const { data, error } = await db
    .from('sellers')
    .select('store_slug, updated_at')
    .eq('is_approved', true)
    .limit(limit);

  if (error) {
    console.error('[sellers.getSellerSlugs]', error.message);
    return [];
  }
  return (data ?? []) as { store_slug: string; updated_at: string }[];
}

/* -------------------------------------------------------------------------- */
/*  Admin / seller-management reads (need the user-scoped client)             */
/* -------------------------------------------------------------------------- */

/** Pending stores, for the admin approval queue. */
export async function listPendingSellers(db: DbClient): Promise<Seller[]> {
  const { data, error } = await db
    .from('sellers')
    .select('*')
    .eq('is_approved', false)
    .order('created_at', { ascending: true });

  if (error) {
    console.error('[sellers.listPendingSellers]', error.message);
    return [];
  }
  return (data ?? []) as Seller[];
}
