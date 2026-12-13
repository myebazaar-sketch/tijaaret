/**
 * Comment thread for a used listing (supabase/used-items.sql).
 *
 * Read through the anonymous client: the RLS policy makes comments public.
 * A missing table (migration not applied) simply renders an empty thread.
 */

import { getPublicClientOrNull } from '@/lib/supabaseServer';
import type { ProductComment } from '@/lib/types';

export async function listProductComments(productId: string): Promise<ProductComment[]> {
  const db = getPublicClientOrNull();
  if (!db || !productId) return [];

  const { data, error } = await db
    .from('product_comments')
    .select('id, product_id, user_id, author_name, body, created_at')
    .eq('product_id', productId)
    .order('created_at', { ascending: true })
    .limit(200);

  if (error) {
    if (error.code !== '42P01' && error.code !== '42703') {
      console.error('[comments.listProductComments]', error.message);
    }
    return [];
  }

  return (data ?? []) as ProductComment[];
}
