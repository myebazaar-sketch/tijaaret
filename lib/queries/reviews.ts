/**
 * Review read models.
 *
 * Reviews are only accepted by the database when the buyer has a *delivered*
 * order containing the product — that rule lives in RLS (`reviews` insert
 * policy), not in the UI.
 */

import { getPublicClientOrNull } from '@/lib/supabaseServer';

export interface ProductReview {
  id: string;
  rating: number;
  comment: string | null;
  buyer_name: string | null;
  is_verified: boolean;
  is_approved: boolean;
  source: 'tijaaret' | 'imported';
  created_at: string;
}

/** True before supabase/reviews-verified.sql has been applied. */
function missingModerationColumn(error: { code?: string; message?: string } | null): boolean {
  return Boolean(
    error &&
      (error.code === '42703' ||
        /column reviews\.(is_verified|is_approved|source) does not exist/i.test(
          error.message ?? '',
        )),
  );
}

/** Reviews shown on the public product page (newest first). */
export async function listProductReviews(
  productId: string,
  limit = 20,
): Promise<ProductReview[]> {
  const db = getPublicClientOrNull();
  if (!db) return [];

  const { data, error } = await db
    .from('reviews')
    .select('id, rating, comment, buyer_name, is_verified, is_approved, source, created_at')
    .eq('product_id', productId)
    .eq('is_approved', true)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    if (!missingModerationColumn(error)) {
      console.error('[reviews.listProductReviews]', error.message);
      return [];
    }

    // Legacy rows predate moderation and were verified purchases.
    const fallback = await db
      .from('reviews')
      .select('id, rating, comment, buyer_name, created_at')
      .eq('product_id', productId)
      .order('created_at', { ascending: false })
      .limit(limit);

    return ((fallback.data ?? []) as Omit<
      ProductReview,
      'is_verified' | 'is_approved' | 'source'
    >[]).map((row) => ({
      ...row,
      is_verified: true,
      is_approved: true,
      source: 'tijaaret' as const,
    }));
  }

  return (data ?? []) as ProductReview[];
}

export interface RatingSummary {
  average: number;
  count: number;
}

/**
 * A store's rating is the average of every review left on its live products.
 * Computed with two cheap queries (product ids -> ratings) so it works through
 * the anonymous client without a custom RPC.
 */
export async function getSellerRatingSummary(sellerId: string): Promise<RatingSummary> {
  const db = getPublicClientOrNull();
  if (!db) return { average: 0, count: 0 };

  const { data: products } = await db
    .from('products')
    .select('id')
    .eq('seller_id', sellerId)
    .eq('is_approved', true);

  const productIds = ((products ?? []) as { id: string }[]).map((row) => row.id);
  if (productIds.length === 0) return { average: 0, count: 0 };

  let { data: reviews, error } = await db
    .from('reviews')
    .select('rating')
    .in('product_id', productIds)
    .eq('is_approved', true);

  if (error && missingModerationColumn(error)) {
    const fallback = await db.from('reviews').select('rating').in('product_id', productIds);
    reviews = fallback.data;
    error = fallback.error;
  }

  if (error || !reviews || reviews.length === 0) return { average: 0, count: 0 };

  const rows = reviews as { rating: number }[];
  const sum = rows.reduce((acc, row) => acc + row.rating, 0);
  return { average: sum / rows.length, count: rows.length };
}
