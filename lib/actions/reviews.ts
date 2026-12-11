'use server';

/**
 * Review submission.
 *
 * The eligibility rule is enforced in the database: the `reviews` INSERT policy
 * only allows a row when the signed-in buyer has a *delivered* order containing
 * that product. This action simply surfaces a friendly message.
 */

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getCurrentUser } from '@/lib/auth/session';
import { isSupabaseConfigured } from '@/lib/env';
import type { ActionResult } from '@/lib/types';

const reviewSchema = z.object({
  productId: z.string().uuid('Invalid product.'),
  rating: z.coerce
    .number()
    .int('Choose a whole number of stars.')
    .min(1, 'Choose at least 1 star.')
    .max(5, 'Rating cannot exceed 5 stars.'),
  comment: z.string().trim().max(1000, 'Keep your review under 1000 characters.').optional(),
});

export async function submitReview(input: {
  productId: string;
  rating: number;
  comment?: string;
}): Promise<ActionResult<null>> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: 'The marketplace database is not connected yet.' };
  }

  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in to write a review.' };

  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Please check your review.' };
  }

  const db = await createSupabaseServerClient();

  const { data: product } = await db
    .from('products')
    .select('slug')
    .eq('id', parsed.data.productId)
    .maybeSingle();

  const { error } = await db.from('reviews').insert({
    product_id: parsed.data.productId,
    buyer_id: user.id,
    rating: parsed.data.rating,
    comment: parsed.data.comment?.trim() || null,
    // The database recomputes this from a Delivered order, and the insert
    // policy allows nothing else. Sending it explicitly keeps the intent clear.
    is_verified: true,
    is_approved: false,
    source: 'tijaaret',
  });

  if (error) {
    if (error.code === '23505') {
      return { ok: false, error: 'You have already reviewed this product.' };
    }
    // RLS rejected the insert: no delivered order for this product.
    if (error.code === '42501' || /row-level security/i.test(error.message)) {
      return { ok: false, error: 'You can review this product once your order is delivered.' };
    }
    if (error.code === '42703' && /is_verified|is_approved|source/i.test(error.message)) {
      return { ok: false, error: 'Reviews are being upgraded. Please try again shortly.' };
    }
    return { ok: false, error: error.message };
  }

  const slug = (product as { slug?: string } | null)?.slug;
  if (slug) revalidatePath(`/product/${slug}`);
  revalidatePath('/orders');
  revalidatePath('/admin/reviews');

  return { ok: true, data: null };
}

/* -------------------------------------------------------------------------- */
/*  Product-page review prompt                                                */
/* -------------------------------------------------------------------------- */

export interface ReviewEligibility {
  authenticated: boolean;
  canReview: boolean;
  alreadyReviewed: boolean;
}

/**
 * Tells the product page whether to show "Write a Review" (delivered purchase)
 * or "Buy this product to review it". Called from a client island so the
 * product page itself can stay cached.
 */
export async function getReviewEligibility(
  productId: string,
): Promise<ReviewEligibility> {
  if (!isSupabaseConfigured) {
    return { authenticated: false, canReview: false, alreadyReviewed: false };
  }

  const uuid = z.string().uuid().safeParse(productId);
  if (!uuid.success) {
    return { authenticated: false, canReview: false, alreadyReviewed: false };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { authenticated: false, canReview: false, alreadyReviewed: false };
  }

  const db = await createSupabaseServerClient();

  const [delivered, review] = await Promise.all([
    db
      .from('orders')
      .select('id, order_items!inner(product_id)')
      .eq('buyer_id', user.id)
      .eq('status', 'delivered')
      .eq('order_items.product_id', uuid.data)
      .limit(1),
    db
      .from('reviews')
      .select('id')
      .eq('product_id', uuid.data)
      .eq('buyer_id', user.id)
      .maybeSingle(),
  ]);

  return {
    authenticated: true,
    canReview: (delivered.data ?? []).length > 0,
    alreadyReviewed: Boolean(review.data),
  };
}
