/**
 * Category queries — tiny dataset, always public.
 */

import { getPublicClientOrNull } from '@/lib/supabaseServer';
import type { Category } from '@/lib/types';

export interface CategoryWithCount extends Category {
  product_count: number;
}

/** All categories, alphabetical. */
export async function listCategories(): Promise<Category[]> {
  const db = getPublicClientOrNull();
  if (!db) return [];

  const { data, error } = await db
    .from('categories')
    .select('id, name, slug, description, image, created_at, updated_at')
    .order('name', { ascending: true });

  if (error) {
    console.error('[categories.listCategories]', error.message);
    return [];
  }
  return (data ?? []) as Category[];
}

/**
 * Categories with a count of publicly visible products.
 * The number always matches what a visitor can actually browse.
 *
 * Why count in JS instead of `products(count)`? PostgREST's embedded
 * aggregate needs table-wide SELECT on `products`, but the anon role only has
 * column-level grants (that is what keeps local_address / local_phone private).
 * Selecting `category_id` works with the narrow grant.
 *
 * RLS still decides visibility: visitors only count approved + active rows,
 * while an admin counts everything they can see — exactly like before.
 */
export async function listCategoriesWithCounts(): Promise<CategoryWithCount[]> {
  const db = getPublicClientOrNull();
  if (!db) return [];

  const [categoriesResult, productsResult] = await Promise.all([
    db
      .from('categories')
      .select('id, name, slug, description, image, created_at, updated_at')
      .order('name', { ascending: true }),
    db
      .from('products')
      .select('category_id')
      .limit(10000),
  ]);

  if (categoriesResult.error) {
    console.error('[categories.listCategoriesWithCounts]', categoriesResult.error.message);
    return [];
  }

  if (productsResult.error) {
    console.error(
      '[categories.listCategoriesWithCounts] product count',
      productsResult.error.message,
    );
  }

  const counts = new Map<string, number>();
  for (const row of (productsResult.data ?? []) as { category_id: string | null }[]) {
    if (row.category_id) counts.set(row.category_id, (counts.get(row.category_id) ?? 0) + 1);
  }

  return ((categoriesResult.data ?? []) as Category[]).map((category) => ({
    ...category,
    product_count: counts.get(category.id) ?? 0,
  }));
}

export async function getCategoryBySlug(slug: string): Promise<Category | null> {
  const db = getPublicClientOrNull();
  if (!db) return null;

  const { data, error } = await db
    .from('categories')
    .select('id, name, slug, description, image, created_at, updated_at')
    .eq('slug', slug)
    .maybeSingle();

  if (error) {
    console.error('[categories.getCategoryBySlug]', error.message);
    return null;
  }
  return (data as Category | null) ?? null;
}

/** Slug list for `app/sitemap.ts`. */
export async function getCategorySlugs(): Promise<{ slug: string; updated_at: string }[]> {
  const db = getPublicClientOrNull();
  if (!db) return [];

  const { data, error } = await db.from('categories').select('slug, updated_at');
  if (error) return [];
  return (data ?? []) as { slug: string; updated_at: string }[];
}
