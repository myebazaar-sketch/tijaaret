'use server';

/**
 * Buyer questions on a used listing.
 *
 * Only signed-in users can post, and only on a live *used* listing — used
 * items have no cart, so the comment thread is how buyers reach the seller.
 */

import { revalidatePath } from 'next/cache';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getCurrentProfile, getCurrentUser } from '@/lib/auth/session';
import { isSupabaseConfigured } from '@/lib/env';
import type { ActionResult } from '@/lib/types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function addProductComment(
  productId: string,
  body: string,
): Promise<ActionResult<null>> {
  if (!isSupabaseConfigured) {
    return { ok: false, error: 'The marketplace database is not connected yet.' };
  }

  if (!UUID.test(productId)) {
    return { ok: false, error: 'This listing could not be found.' };
  }

  const text = (body ?? '').replace(/\r\n/g, '\n').trim();
  if (text.length === 0) return { ok: false, error: 'Write your question first.' };
  if (text.length > 1000) return { ok: false, error: 'Keep your comment under 1000 characters.' };

  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Log in to ask the seller a question.' };

  const db = await createSupabaseServerClient();

  const { data, error: productError } = await db
    .from('products')
    .select('id, slug, item_condition')
    .eq('id', productId)
    .eq('is_approved', true)
    .eq('is_active', true)
    .maybeSingle();

  const product = data as { id: string; slug: string; item_condition: string } | null;

  if (productError || !product || product.item_condition !== 'used') {
    return { ok: false, error: 'Comments are only open on used listings.' };
  }

  const profile = await getCurrentProfile();
  const authorName =
    profile?.name?.trim() || user.email?.split('@')[0] || 'Tijaaret buyer';

  const { error } = await db.from('product_comments').insert({
    product_id: product.id,
    user_id: user.id,
    author_name: authorName,
    body: text,
  });

  if (error) {
    // 42P01 / 42703 = the used-items migration is not applied yet.
    if (error.code === '42P01' || error.code === '42703') {
      return { ok: false, error: 'Comments are not enabled yet. Please try again later.' };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath(`/product/${product.slug}`);
  revalidatePath('/used');
  return { ok: true, data: null };
}
