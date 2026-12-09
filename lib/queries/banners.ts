/**
 * Homepage banners.
 *
 * Everything on the homepage hero comes from the database — no hard-coded
 * images. When no active banner exists the page falls back to the brand
 * tagline block.
 */

import { getPublicClientOrNull } from '@/lib/supabaseServer';

export interface HeroBanner {
  id: string;
  title: string;
  subtitle: string | null;
  button_text: string | null;
  link: string | null;
  image: string | null;
}

/** Active banners, highest priority first. */
export async function listActiveBanners(limit = 3): Promise<HeroBanner[]> {
  const db = getPublicClientOrNull();
  if (!db) return [];

  const { data, error } = await db
    .from('banners')
    .select('id, title, subtitle, button_text, link, image')
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('[banners.listActiveBanners]', error.message);
    return [];
  }

  return (data ?? []) as HeroBanner[];
}
