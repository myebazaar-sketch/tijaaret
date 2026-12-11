/**
 * Blog read models.
 *
 * Public pages use the anonymous client so RLS only returns approved posts.
 * Author/admin screens pass their user-scoped client so RLS exposes their own
 * pending/rejected posts.
 */

import { getPublicClientOrNull, type DbClient } from '@/lib/supabaseServer';
import type { BlogPost, BlogPostWithStore } from '@/lib/types';

export interface BlogPostSummary {
  id: string;
  author_id: string;
  author_name: string;
  title: string;
  slug: string;
  excerpt: string | null;
  cover_image: string | null;
  video_url: string | null;
  tags: string[] | null;
  published_at: string | null;
  created_at: string;
  seller: { store_name: string; store_slug: string } | null;
}

const SUMMARY_COLUMNS =
  'id, author_id, author_name, title, slug, excerpt, cover_image, video_url, tags, published_at, created_at';

const DETAIL_COLUMNS =
  'id, author_id, author_name, title, slug, excerpt, content, cover_image, video_url, focus_keyword, seo_title, seo_description, tags, status, rejection_note, published_at, created_at, updated_at';

async function attachStores<T extends { author_id: string }>(
  db: DbClient,
  rows: T[],
): Promise<(T & { seller: { store_name: string; store_slug: string } | null })[]> {
  if (rows.length === 0) return [];

  const authorIds = [...new Set(rows.map((row) => row.author_id))];
  const { data } = await db
    .from('sellers')
    .select('user_id, store_name, store_slug')
    .in('user_id', authorIds)
    .eq('is_approved', true);

  const stores = new Map(
    ((data ?? []) as { user_id: string; store_name: string; store_slug: string }[]).map(
      (store) => [store.user_id, store] as const,
    ),
  );

  return rows.map((row) => {
    const store = stores.get(row.author_id);
    return {
      ...row,
      seller: store ? { store_name: store.store_name, store_slug: store.store_slug } : null,
    };
  });
}

/** Approved posts for `/blog`. */
export async function listApprovedBlogPosts({
  limit = 12,
  offset = 0,
}: { limit?: number; offset?: number } = {}): Promise<{
  items: BlogPostSummary[];
  total: number;
}> {
  const db = getPublicClientOrNull();
  if (!db) return { items: [], total: 0 };

  const { data, error, count } = await db
    .from('blog_posts')
    .select(SUMMARY_COLUMNS, { count: 'exact' })
    .eq('status', 'approved')
    .order('published_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) {
    console.error('[blog.listApprovedBlogPosts]', error.message);
    return { items: [], total: 0 };
  }

  return {
    items: await attachStores(db, (data ?? []) as BlogPostSummary[]),
    total: count ?? 0,
  };
}

/** One approved post for `/blog/[slug]`. */
export async function getBlogPostBySlug(slug: string): Promise<BlogPostWithStore | null> {
  const db = getPublicClientOrNull();
  if (!db) return null;

  const { data, error } = await db
    .from('blog_posts')
    .select(DETAIL_COLUMNS)
    .eq('slug', slug)
    .eq('status', 'approved')
    .maybeSingle();

  if (error) {
    console.error('[blog.getBlogPostBySlug]', error.message);
    return null;
  }
  if (!data) return null;

  const [post] = await attachStores(db, [data as BlogPost]);
  return (post as BlogPostWithStore) ?? null;
}

/** The signed-in author's own posts (any status). */
export async function listAuthorBlogPosts(
  db: DbClient,
  authorId: string,
): Promise<BlogPost[]> {
  const { data, error } = await db
    .from('blog_posts')
    .select(DETAIL_COLUMNS)
    .eq('author_id', authorId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[blog.listAuthorBlogPosts]', error.message);
    return [];
  }

  return (data ?? []) as BlogPost[];
}

/** One post owned by the author, for editing. */
export async function getAuthorBlogPost(
  db: DbClient,
  id: string,
  authorId: string,
): Promise<BlogPost | null> {
  const { data, error } = await db
    .from('blog_posts')
    .select(DETAIL_COLUMNS)
    .eq('id', id)
    .eq('author_id', authorId)
    .maybeSingle();

  if (error) {
    console.error('[blog.getAuthorBlogPost]', error.message);
    return null;
  }

  return (data as BlogPost | null) ?? null;
}

export interface PendingBlogPostRow {
  id: string;
  author_id: string;
  author_name: string;
  title: string;
  slug: string;
  excerpt: string | null;
  cover_image: string | null;
  tags: string[] | null;
  status: 'pending';
  created_at: string;
}

/** Admin moderation queue. */
export async function listPendingBlogPosts(db: DbClient): Promise<PendingBlogPostRow[]> {
  const { data, error } = await db
    .from('blog_posts')
    .select('id, author_id, author_name, title, slug, excerpt, cover_image, tags, status, created_at')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(100);

  if (error) {
    console.error('[blog.listPendingBlogPosts]', error.message);
    return [];
  }

  return (data ?? []) as PendingBlogPostRow[];
}

/** Approved slugs for the sitemap. */
export async function getBlogSlugs(
  limit = 5000,
): Promise<{ slug: string; updated_at: string }[]> {
  const db = getPublicClientOrNull();
  if (!db) return [];

  const { data, error } = await db
    .from('blog_posts')
    .select('slug, updated_at')
    .eq('status', 'approved')
    .order('updated_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('[blog.getBlogSlugs]', error.message);
    return [];
  }

  return (data ?? []) as { slug: string; updated_at: string }[];
}
