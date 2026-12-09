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
 * The embedded `products(count)` respects RLS, so the number always matches
 * what a visitor can actually browse.
 */
export async function listCategoriesWithCounts(): Promise<CategoryWithCount[]> {
  const db = getPublicClientOrNull();
  if (!db) return [];

  const { data, error } = await db
    .from('categories')
    .select('id, name, slug, description, image, created_at, updated_at, products(count)')
    .order('name', { ascending: true });

  if (error) {
    console.error('[categories.listCategoriesWithCounts]', error.message);
    return [];
  }

  return (data ?? []).map((row) => {
    const { products, ...category } = row as unknown as Category & {
      products: { count: number }[];
    };
    return {
      ...category,
      product_count: products?.[0]?.count ?? 0,
    };
  });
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
