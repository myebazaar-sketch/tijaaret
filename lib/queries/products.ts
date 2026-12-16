/**
 * Product queries.
 *
 * Everything here reads through the ANONYMOUS, cookie-free client, so the
 * database only ever returns rows the public is allowed to see
 * (approval_status = 'approved' AND is_active = true) — enforced by RLS, not by us.
 */

import { cache } from 'react';
import { getPublicClientOrNull, type DbClient } from '@/lib/supabaseServer';
import { cityOrFilter } from '@/lib/local';
import type { ProductWithRelations } from '@/lib/types';

/**
 * Columns + joined store & category, reused by every public product query.
 *
 * `local_address` and `local_phone` are deliberately absent: the anon role has
 * no SELECT privilege on them, and they must never reach public HTML. Signed-in
 * buyers fetch them through `getLocalPickupDetails()` in `lib/actions/local.ts`.
 */
const PRODUCT_WITH_RELATIONS = `
  id, seller_id, category_id, name, slug, short_description, description,
  price, mrp, stock, images, attributes,
  is_halal, is_veg, is_alcohol_free, certification_note,
  selling_type, local_city, local_delivery_type, local_radius, show_address_publicly,
  delivery_charge,
  approval_status, rejection_note, is_approved, is_active, created_at, updated_at,
  seller:sellers!products_seller_id_fkey ( id, store_name, store_slug, logo, city, state ),
  category:categories!products_category_id_fkey ( id, name, slug )
`;

/** SEO columns added by supabase/product-seo.sql (video by product-video.sql). */
const PRODUCT_SEO_COLUMNS = 'focus_keyword, seo_title, seo_description, tags, video_url';

/** Detail views need SEO + preparation/condition columns; list views do not. */
const PRODUCT_WITH_RELATIONS_SEO = PRODUCT_WITH_RELATIONS.replace(
  'certification_note,',
  `certification_note, ${PRODUCT_SEO_COLUMNS}, preparation_days, item_condition, condition_note,`,
);

/** True before the SEO / video migrations have been applied. */
function missingSeoColumns(error: { code?: string; message?: string } | null): boolean {
  return Boolean(
    error &&
      (error.code === '42703' ||
        /column products\.(focus_keyword|seo_title|seo_description|tags|video_url) does not exist/i.test(
          error.message ?? '',
        )),
  );
}

/** Rows returned without the SEO columns still satisfy the app's contract. */
function withSeoDefaults(row: Record<string, unknown>): ProductWithRelations {
  return {
    focus_keyword: null,
    seo_title: null,
    seo_description: null,
    tags: null,
    video_url: null,
    ...row,
  } as ProductWithRelations;
}

/**
 * Adds approved-review averages to a listing page in one extra query.
 * Ratings are optional presentation data; a failure leaves the cards as-is.
 */
async function attachRatingAverages(
  db: DbClient,
  rows: ProductWithRelations[],
): Promise<ProductWithRelations[]> {
  if (rows.length === 0) return rows;

  const ids = [...new Set(rows.map((row) => row.id))];

  let { data, error } = await db
    .from('reviews')
    .select('product_id, rating')
    .in('product_id', ids)
    .eq('is_approved', true);

  if (error?.code === '42703') {
    // reviews.is_approved arrives with supabase/reviews-verified.sql.
    const fallback = await db
      .from('reviews')
      .select('product_id, rating')
      .in('product_id', ids);
    data = fallback.data;
    error = fallback.error;
  }

  if (error || !data) return rows;

  const stats = new Map<string, { sum: number; count: number }>();
  for (const row of data as { product_id: string; rating: number }[]) {
    const current = stats.get(row.product_id) ?? { sum: 0, count: 0 };
    current.sum += Number(row.rating) || 0;
    current.count += 1;
    stats.set(row.product_id, current);
  }

  return rows.map((row) => {
    const stat = stats.get(row.id);
    return {
      ...row,
      rating_average: stat ? Math.round((stat.sum / stat.count) * 10) / 10 : 0,
      rating_count: stat?.count ?? 0,
    };
  });
}

/**
 * Adds the optional `preparation_days` value (supabase/product-preparation-time.sql).
 *
 * It is fetched separately instead of joining the main product SELECT so a
 * deploy that lands before the migration still works: a missing column (or a
 * missing anon grant) simply leaves the field null and the badge is hidden.
 */
async function attachPreparationDays(
  db: DbClient,
  rows: ProductWithRelations[],
): Promise<ProductWithRelations[]> {
  if (rows.length === 0) return rows;

  const ids = [...new Set(rows.map((row) => row.id))];

  const { data, error } = await db
    .from('products')
    .select('id, preparation_days')
    .in('id', ids);

  if (error || !data) return rows;

  const days = new Map<string, number | null>();
  for (const row of data as { id: string; preparation_days: number | null }[]) {
    days.set(row.id, row.preparation_days);
  }

  return rows.map((row) => ({ ...row, preparation_days: days.get(row.id) ?? null }));
}

/**
 * Adds the reviewer's private note (supabase/product-review-notes.sql).
 *
 * Fetched in its own query, like `preparation_days`, so a deploy that lands
 * before the migration still works — a missing column simply leaves the note
 * empty. Public product queries are anon, which has no grant on this column,
 * so buyers never receive it.
 */
async function attachAdminNotes(
  db: DbClient,
  rows: ProductWithRelations[],
): Promise<ProductWithRelations[]> {
  if (rows.length === 0) return rows;

  const ids = [...new Set(rows.map((row) => row.id))];

  const { data, error } = await db
    .from('products')
    .select('id, admin_note')
    .in('id', ids);

  if (error || !data) return rows;

  const notes = new Map<string, string | null>();
  for (const row of data as { id: string; admin_note: string | null }[]) {
    notes.set(row.id, row.admin_note);
  }

  return rows.map((row) => ({ ...row, admin_note: notes.get(row.id) ?? null }));
}

/**
 * Adds the optional `item_condition` / `condition_note` pair
 * (supabase/used-items.sql).
 *
 * Like `preparation_days`, it is fetched in its own query so a deploy that
 * lands before the migration keeps working: a missing column simply means
 * every row is treated as a brand-new product.
 */
async function attachCondition(
  db: DbClient,
  rows: ProductWithRelations[],
): Promise<ProductWithRelations[]> {
  if (rows.length === 0) return rows;

  const ids = [...new Set(rows.map((row) => row.id))];

  const { data, error } = await db
    .from('products')
    .select('id, item_condition, condition_note')
    .in('id', ids);

  if (error || !data) {
    return rows.map((row) => ({
      ...row,
      item_condition: row.item_condition ?? 'new',
      condition_note: row.condition_note ?? null,
    }));
  }

  const conditions = new Map<string, { condition: 'new' | 'used'; note: string | null }>();
  for (const row of data as { id: string; item_condition: string; condition_note: string | null }[]) {
    conditions.set(row.id, {
      condition: row.item_condition === 'used' ? 'used' : 'new',
      note: row.condition_note,
    });
  }

  return rows.map((row) => {
    const extra = conditions.get(row.id);
    return {
      ...row,
      item_condition: extra?.condition ?? 'new',
      condition_note: extra?.note ?? null,
    };
  });
}

/**
 * Everything a listing card or product page needs on top of the base row:
 * approved-review averages plus the optional preparation time.
 */
async function attachRatings(
  db: DbClient,
  rows: ProductWithRelations[],
): Promise<ProductWithRelations[]> {
  if (rows.length === 0) return rows;

  // All three are independent lookups — run them in parallel instead of one
  // round-trip after another (cuts ~300–600ms from every list/product page).
  const [rated, prepared, conditioned] = await Promise.all([
    attachRatingAverages(db, rows),
    attachPreparationDays(db, rows),
    attachCondition(db, rows),
  ]);

  return rows.map((row, index) => ({
    ...row,
    rating_average: rated[index]?.rating_average ?? 0,
    rating_count: rated[index]?.rating_count ?? 0,
    preparation_days: prepared[index]?.preparation_days ?? null,
    item_condition: conditioned[index]?.item_condition ?? 'new',
    condition_note: conditioned[index]?.condition_note ?? null,
  }));
}

interface QueryOutcome<T> {
  data: T | null;
  error: { code?: string; message?: string } | null;
  count?: number | null;
}

/**
 * Runs a catalogue query that hides used items, retrying without the filter
 * when `products.item_condition` does not exist yet (migration not applied).
 * That keeps every public page working on an older database.
 */
async function withoutUsedItems<T>(
  run: (applyFilter: boolean) => PromiseLike<QueryOutcome<T>>,
): Promise<QueryOutcome<T>> {
  const first = await run(true);
  if (first.error?.code === '42703') return run(false);
  return first;
}

/** Columns for the seller's own rows (owner-only, includes the private fields). */
const PRODUCT_SELLER_COLUMNS = `
  id, seller_id, category_id, name, slug, short_description, description,
  price, mrp, stock, images, attributes,
  is_halal, is_veg, is_alcohol_free, certification_note,
  selling_type, local_city, local_address, local_phone, local_delivery_type,
  local_radius, delivery_charge, show_address_publicly,
  approval_status, rejection_note, is_approved, is_active, created_at, updated_at,
  category:categories!products_category_id_fkey ( id, name, slug )
`;

const PRODUCT_SELLER_COLUMNS_SEO = PRODUCT_SELLER_COLUMNS.replace(
  'certification_note,',
  `certification_note, ${PRODUCT_SEO_COLUMNS},`,
);

export type ProductSort = 'newest' | 'price-asc' | 'price-desc';

export interface ListProductsOptions {
  categoryId?: string | null;
  /** Match any of these categories (used by homepage shelves / related groups). */
  categoryIds?: string[] | null;
  sellerId?: string | null;
  limit?: number;
  offset?: number;
  sort?: ProductSort;
  /** When set, only local listings in this city (selling_type local_only). */
  localCity?: string | null;
}

export interface ListProductsResult {
  items: ProductWithRelations[];
  total: number;
}

/** Paginated catalogue listing. */
export async function listProducts({
  categoryId,
  categoryIds = null,
  sellerId,
  limit = 24,
  offset = 0,
  sort = 'newest',
  localCity = null,
}: ListProductsOptions = {}): Promise<ListProductsResult> {
  const db = getPublicClientOrNull();
  if (!db) return { items: [], total: 0 };

  const { data, error, count } = await withoutUsedItems((applyFilter) => {
    let query = db
      .from('products')
      .select(PRODUCT_WITH_RELATIONS, { count: 'exact' })
      .eq('is_approved', true)
      .eq('is_active', true);

    if (applyFilter) query = query.eq('item_condition', 'new');
    if (categoryId) query = query.eq('category_id', categoryId);
    else if (categoryIds && categoryIds.length > 0) {
      query = query.in('category_id', categoryIds);
    }
    if (sellerId) query = query.eq('seller_id', sellerId);

    if (localCity) {
      const filter = cityOrFilter(localCity);
      if (filter) {
        query = query.eq('selling_type', 'local_only').or(filter);
      }
    }

    if (sort === 'price-asc') {
      query = query.order('price', { ascending: true });
    } else if (sort === 'price-desc') {
      query = query.order('price', { ascending: false });
    } else {
      query = query.order('created_at', { ascending: false });
    }

    return query.range(offset, offset + limit - 1);
  });

  if (error) {
    console.error('[products.listProducts]', error.message);
    return { items: [], total: 0 };
  }

  return {
    items: await attachRatings(db, (data ?? []) as unknown as ProductWithRelations[]),
    total: count ?? 0,
  };
}

/** Single product page lookup by slug. Returns null when not publicly visible. */
async function getProductBySlugUncached(slug: string): Promise<ProductWithRelations | null> {
  const db = getPublicClientOrNull();
  if (!db) return null;

  const { data, error } = await db
    .from('products')
    .select(PRODUCT_WITH_RELATIONS_SEO)
    .eq('slug', slug)
    .eq('is_approved', true)
    .eq('is_active', true)
    .maybeSingle();

  if (error) {
    if (!missingSeoColumns(error)) {
      console.error('[products.getProductBySlug]', error.message);
      return null;
    }

    const fallback = await db
      .from('products')
      .select(PRODUCT_WITH_RELATIONS)
      .eq('slug', slug)
      .eq('is_approved', true)
      .eq('is_active', true)
      .maybeSingle();

    if (fallback.error || !fallback.data) return null;
    const fallbackRow = withSeoDefaults(fallback.data as Record<string, unknown>);
    const [prepared, conditioned] = await Promise.all([
      attachPreparationDays(db, [fallbackRow]),
      attachCondition(db, [fallbackRow]),
    ]);
    return {
      ...fallbackRow,
      preparation_days: prepared[0]?.preparation_days ?? null,
      item_condition: conditioned[0]?.item_condition ?? 'new',
      condition_note: conditioned[0]?.condition_note ?? null,
    };
  }

  const row = (data as unknown as ProductWithRelations | null) ?? null;
  if (!row) return null;

  // All detail columns were selected in the single query above.
  return {
    ...row,
    preparation_days: row.preparation_days ?? null,
    item_condition: row.item_condition ?? 'new',
    condition_note: row.condition_note ?? null,
  };
}

/** Deduped between generateMetadata() and the page in the same request. */
export const getProductBySlug = cache(getProductBySlugUncached);

export interface SearchProductsOptions {
  limit?: number;
  /** Restrict results to local listings in this city. */
  localCity?: string | null;
}

/**
 * Full-text-ish search. PostgREST's `or` filter is comma/placeholder based, so
 * the term is sanitised before interpolation. Backed by the pg_trgm GIN indexes.
 */
export async function searchProducts(
  term: string,
  { limit = 24, localCity = null }: SearchProductsOptions = {},
): Promise<ProductWithRelations[]> {
  const db = getPublicClientOrNull();
  if (!db) return [];

  const q = term
    .replace(/[%,()*\\:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  if (!q) return [];

  const { data, error } = await withoutUsedItems((applyFilter) => {
    let query = db
      .from('products')
      .select(PRODUCT_WITH_RELATIONS)
      .eq('is_approved', true)
      .eq('is_active', true)
      .or(`name.ilike.%${q}%,short_description.ilike.%${q}%,description.ilike.%${q}%`);

    if (applyFilter) query = query.eq('item_condition', 'new');

    if (localCity) {
      const filter = cityOrFilter(localCity);
      if (filter) {
        query = query.eq('selling_type', 'local_only').or(filter);
      }
    }

    return query.order('created_at', { ascending: false }).limit(limit);
  });

  if (error) {
    console.error('[products.searchProducts]', error.message);
    return [];
  }

  return attachRatings(db, (data ?? []) as unknown as ProductWithRelations[]);
}

/**
 * Local catalogue for /city/[city]: approved listings the seller offers in
 * this city (either local-only or "both").
 */
export async function listLocalProducts(
  city: string,
  limit = 48,
): Promise<ProductWithRelations[]> {
  const db = getPublicClientOrNull();
  if (!db || !city.trim()) return [];

  const filter = cityOrFilter(city);
  if (!filter) return [];

  const { data, error } = await withoutUsedItems((applyFilter) => {
    let query = db
      .from('products')
      .select(PRODUCT_WITH_RELATIONS)
      .eq('is_approved', true)
      .eq('is_active', true)
      .eq('selling_type', 'local_only')
      .or(filter);

    if (applyFilter) query = query.eq('item_condition', 'new');
    return query.order('created_at', { ascending: false }).limit(limit);
  });

  if (error) {
    console.error('[products.listLocalProducts]', error.message);
    return [];
  }

  return attachRatings(db, (data ?? []) as unknown as ProductWithRelations[]);
}

/** Distinct cities that currently have local listings (for /sitemap.xml). */
export async function getLocalCities(limit = 500): Promise<string[]> {
  const db = getPublicClientOrNull();
  if (!db) return [];

  const { data, error } = await db
    .from('products')
    .select('local_city')
    .eq('is_approved', true)
    .eq('is_active', true)
    .eq('selling_type', 'local_only')
    .not('local_city', 'is', null)
    .limit(limit);

  if (error) {
    console.error('[products.getLocalCities]', error.message);
    return [];
  }

  const seen = new Map<string, string>();
  for (const row of (data ?? []) as { local_city: string | null }[]) {
    const city = row.local_city?.trim();
    if (city) seen.set(city.toLowerCase(), city);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/** Same category, different product. */
export async function getRelatedProducts(
  categoryId: string | null,
  excludeProductId: string,
  limit = 4,
): Promise<ProductWithRelations[]> {
  const db = getPublicClientOrNull();
  if (!db || !categoryId) return [];

  const { data, error } = await withoutUsedItems((applyFilter) => {
    let query = db
      .from('products')
      .select(PRODUCT_WITH_RELATIONS)
      .eq('category_id', categoryId)
      .eq('is_approved', true)
      .eq('is_active', true)
      .neq('id', excludeProductId);

    if (applyFilter) query = query.eq('item_condition', 'new');
    return query.order('created_at', { ascending: false }).limit(limit);
  });

  if (error) return [];
  return attachRatings(db, (data ?? []) as unknown as ProductWithRelations[]);
}

/** Other live listings from the same store — the "More from this seller" rail. */
export async function getMoreFromSeller(
  sellerId: string,
  excludeProductId: string,
  limit = 4,
): Promise<ProductWithRelations[]> {
  const db = getPublicClientOrNull();
  if (!db) return [];

  const { data, error } = await db
    .from('products')
    .select(PRODUCT_WITH_RELATIONS)
    .eq('seller_id', sellerId)
    .eq('is_approved', true)
    .eq('is_active', true)
    .neq('id', excludeProductId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) return [];
  return attachRatings(db, (data ?? []) as unknown as ProductWithRelations[]);
}

export interface ProductRating {
  average: number;
  count: number;
}

/** Aggregate a product's reviews (ratings are small, so this stays cheap). */
export async function getProductRating(productId: string): Promise<ProductRating> {
  const db = getPublicClientOrNull();
  if (!db) return { average: 0, count: 0 };

  let { data, error } = await db
    .from('reviews')
    .select('rating')
    .eq('product_id', productId)
    .eq('is_approved', true);

  if (error?.code === '42703') {
    // reviews.is_approved arrives with supabase/reviews-verified.sql.
    const fallback = await db.from('reviews').select('rating').eq('product_id', productId);
    data = fallback.data;
    error = fallback.error;
  }

  if (error || !data || data.length === 0) return { average: 0, count: 0 };

  const rows = data as { rating: number }[];
  const sum = rows.reduce((acc, row) => acc + row.rating, 0);
  return { average: sum / rows.length, count: rows.length };
}

/** Slug list for `app/sitemap.ts`. */
export async function getProductSlugs(
  limit = 5000,
): Promise<{ slug: string; updated_at: string }[]> {
  const db = getPublicClientOrNull();
  if (!db) return [];

  const { data, error } = await db
    .from('products')
    .select('slug, updated_at')
    .eq('is_approved', true)
    .eq('is_active', true)
    .order('updated_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('[products.getProductSlugs]', error.message);
    return [];
  }

  return (data ?? []) as { slug: string; updated_at: string }[];
}

/* -------------------------------------------------------------------------- */
/*  Seller dashboard (authenticated)                                          */
/* -------------------------------------------------------------------------- */

/**
 * Products owned by a store, including drafts, pending and rejected rows.
 * Requires the user-scoped client so RLS can prove ownership.
 */
export async function listSellerProducts(
  db: DbClient,
  sellerId: string,
  condition: 'new' | 'used' | null = null,
): Promise<{ items: ProductWithRelations[]; total: number }> {
  const { data, error, count } = await db
    .from('products')
    .select(PRODUCT_SELLER_COLUMNS, { count: 'exact' })
    .eq('seller_id', sellerId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[products.listSellerProducts]', error.message);
    return { items: [], total: 0 };
  }

  const items = await attachAdminNotes(
    db,
    await attachRatings(db, (data ?? []) as unknown as ProductWithRelations[]),
  );

  if (!condition) return { items, total: count ?? 0 };

  const filtered = items.filter((item) => item.item_condition === condition);
  return { items: filtered, total: filtered.length };
}

/** Single product for the owner (any status), used by the edit screen. */
export async function getSellerProductById(
  db: DbClient,
  productId: string,
): Promise<ProductWithRelations | null> {
  const { data, error } = await db
    .from('products')
    .select(PRODUCT_SELLER_COLUMNS_SEO)
    .eq('id', productId)
    .maybeSingle();

  if (error) {
    if (!missingSeoColumns(error)) {
      console.error('[products.getSellerProductById]', error.message);
      return null;
    }

    const fallback = await db
      .from('products')
      .select(PRODUCT_SELLER_COLUMNS)
      .eq('id', productId)
      .maybeSingle();

    if (fallback.error || !fallback.data) return null;
    const [fallbackRow] = await attachAdminNotes(
      db,
      await attachCondition(
        db,
        await attachPreparationDays(db, [withSeoDefaults(fallback.data as Record<string, unknown>)]),
      ),
    );
    return fallbackRow ?? null;
  }

  const row = (data as unknown as ProductWithRelations | null) ?? null;
  if (!row) return null;

  const [withExtras] = await attachAdminNotes(
    db,
    await attachCondition(db, await attachPreparationDays(db, [row])),
  );
  return withExtras ?? null;
}

/* -------------------------------------------------------------------------- */
/*  Used items (/used)                                                        */
/* -------------------------------------------------------------------------- */

export interface ListUsedItemsOptions {
  categoryId?: string | null;
  sellerId?: string | null;
  /** City name from the left-hand filter (ILIKE, aliases handled). */
  city?: string | null;
  /** Free-text search across name / short description / description. */
  q?: string | null;
  limit?: number;
  offset?: number;
}

export interface ListUsedItemsResult {
  items: ProductWithRelations[];
  total: number;
}

/**
 * The /used hub: approved, active, second-hand listings only, newest first.
 * Returns an empty page (not an error) before supabase/used-items.sql is
 * applied — 42703 means the column is missing.
 */
export async function listUsedItems({
  categoryId = null,
  sellerId = null,
  city = null,
  q = null,
  limit = 24,
  offset = 0,
}: ListUsedItemsOptions = {}): Promise<ListUsedItemsResult> {
  const db = getPublicClientOrNull();
  if (!db) return { items: [], total: 0 };

  let query = db
    .from('products')
    .select(PRODUCT_WITH_RELATIONS, { count: 'exact' })
    .eq('is_approved', true)
    .eq('is_active', true)
    .eq('item_condition', 'used');

  if (categoryId) query = query.eq('category_id', categoryId);
  if (sellerId) query = query.eq('seller_id', sellerId);

  if (city) {
    const filter = cityOrFilter(city);
    if (filter) query = query.or(filter);
  }

  if (q) {
    const term = q.replace(/[%,()*\\:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (term) {
      query = query.or(
        `name.ilike.%${term}%,short_description.ilike.%${term}%,description.ilike.%${term}%`,
      );
    }
  }

  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) {
    if (error.code !== '42703') {
      console.error('[products.listUsedItems]', error.message);
    }
    return { items: [], total: 0 };
  }

  return {
    items: await attachRatings(db, (data ?? []) as unknown as ProductWithRelations[]),
    total: count ?? 0,
  };
}

/** Categories with at least one live used listing, ready for the /used sidebar. */
export async function getUsedCategoryCounts(
  limit = 5000,
): Promise<{ category_id: string | null; count: number }[]> {
  const db = getPublicClientOrNull();
  if (!db) return [];

  const { data, error } = await db
    .from('products')
    .select('category_id')
    .eq('is_approved', true)
    .eq('is_active', true)
    .eq('item_condition', 'used')
    .limit(limit);

  if (error) {
    if (error.code !== '42703') {
      console.error('[products.getUsedCategoryCounts]', error.message);
    }
    return [];
  }

  const counts = new Map<string | null, number>();
  for (const row of (data ?? []) as { category_id: string | null }[]) {
    counts.set(row.category_id, (counts.get(row.category_id) ?? 0) + 1);
  }

  return [...counts.entries()].map(([category_id, count]) => ({ category_id, count }));
}

/** Cities that currently have live used listings (left sidebar of /used). */
export async function getUsedCities(limit = 1000): Promise<string[]> {
  const db = getPublicClientOrNull();
  if (!db) return [];

  const { data, error } = await db
    .from('products')
    .select('local_city')
    .eq('is_approved', true)
    .eq('is_active', true)
    .eq('item_condition', 'used')
    .not('local_city', 'is', null)
    .limit(limit);

  if (error) {
    if (error.code !== '42703') {
      console.error('[products.getUsedCities]', error.message);
    }
    return [];
  }

  const seen = new Map<string, string>();
  for (const row of (data ?? []) as { local_city: string | null }[]) {
    const city = row.local_city?.trim();
    if (city) seen.set(city.toLowerCase(), city);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}
