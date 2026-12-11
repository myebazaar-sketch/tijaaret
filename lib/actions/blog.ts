'use server';

/**
 * Blog authoring.
 *
 * Any signed-in user may submit a post. New/edited posts always go through
 * moderation: the database trigger and RLS force `status = 'pending'`, while an
 * admin can later approve or reject the post.
 */

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createSupabaseServerClient, type DbClient } from '@/lib/supabaseServer';
import { getCurrentUser } from '@/lib/auth/session';
import { isSupabaseConfigured } from '@/lib/env';
import { plainTextFromHtml, sanitizeProductHtml } from '@/lib/rich-text';
import { slugify } from '@/lib/utils';
import { parseYouTubeId, youtubeWatchUrl } from '@/lib/youtube';
import type { ActionResult, BlogPostInput } from '@/lib/types';

const NOT_CONNECTED = {
  ok: false as const,
  error: 'The marketplace database is not connected yet. Add your Supabase keys and retry.',
};

const blogSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(5, 'Write a title of at least 5 characters.').max(140),
  slug: z.string().trim().max(120).optional().default(''),
  authorName: z.string().trim().max(80).optional().default(''),
  excerpt: z.string().trim().max(300, 'Keep the excerpt under 300 characters.').optional().default(''),
  content: z.string().trim().max(30000, 'The post is too long.').optional().default(''),
  coverImage: z
    .union([z.literal(''), z.string().trim().url('Cover image URL is invalid.')])
    .optional()
    .default(''),
  videoUrl: z.string().trim().max(300).optional().default(''),
  focusKeyword: z.string().trim().max(80).optional().default(''),
  seoTitle: z
    .string()
    .trim()
    .max(60, 'SEO title must be 60 characters or less.')
    .optional()
    .default(''),
  seoDescription: z
    .string()
    .trim()
    .max(160, 'SEO description must be 160 characters or less.')
    .optional()
    .default(''),
  tags: z
    .array(z.string().trim().min(1).max(40))
    .max(5, 'Add up to 5 tags.')
    .optional()
    .default([]),
}).superRefine((data, ctx) => {
  if (data.videoUrl && !parseYouTubeId(data.videoUrl)) {
    ctx.addIssue({
      code: 'custom',
      path: ['videoUrl'],
      message: 'Paste a valid YouTube video or Shorts link.',
    });
  }
});

function firstIssue(error: z.ZodError): { message: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    fieldErrors[key] ??= issue.message;
  }
  return { message: error.issues[0]?.message ?? 'Please check the post.', fieldErrors };
}

async function slugIsTaken(db: DbClient, slug: string, excludeId?: string): Promise<boolean> {
  const { data, error } = await db.from('blog_posts').select('id').eq('slug', slug).limit(5);
  if (error) return false;
  return ((data ?? []) as { id: string }[]).some((row) => row.id !== excludeId);
}

async function uniqueSlug(db: DbClient, base: string): Promise<string> {
  const root = slugify(base) || 'post';
  let candidate = root;
  for (let i = 2; i <= 60; i += 1) {
    if (!(await slugIsTaken(db, candidate))) return candidate;
    candidate = `${root}-${i}`;
  }
  return `${root}-${Date.now()}`;
}

/** Debounced live check for the blog slug field. */
export async function checkBlogSlug(
  rawSlug: string,
  excludePostId?: string,
): Promise<{ available: boolean; slug: string }> {
  const slug = slugify(rawSlug ?? '');
  if (!isSupabaseConfigured || !slug) return { available: false, slug };

  const db = await createSupabaseServerClient();
  const available = !(await slugIsTaken(db, slug, excludePostId));
  return { available, slug };
}

export async function saveBlogPost(
  input: BlogPostInput,
): Promise<ActionResult<{ id: string; slug: string }>> {
  if (!isSupabaseConfigured) return NOT_CONNECTED;

  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in to publish a post.' };

  const parsed = blogSchema.safeParse(input);
  if (!parsed.success) {
    const { message, fieldErrors } = firstIssue(parsed.error);
    return { ok: false, error: message, fieldErrors };
  }

  const data = parsed.data;
  const safeContent = sanitizeProductHtml(data.content ?? '');
  if (!plainTextFromHtml(safeContent)) {
    return {
      ok: false,
      error: 'Write the post content before submitting.',
      fieldErrors: { content: 'Write the post content before submitting.' },
    };
  }

  const db = await createSupabaseServerClient();
  const requestedSlug = slugify(data.slug ?? '');

  if (data.id) {
    const { data: existing } = await db
      .from('blog_posts')
      .select('slug, author_id, status')
      .eq('id', data.id)
      .eq('author_id', user.id)
      .maybeSingle();

    if (!existing) return { ok: false, error: 'That post no longer exists.' };

    const current = existing as { slug: string; author_id: string; status: string };
    let nextSlug = current.slug;

    if (requestedSlug && requestedSlug !== current.slug) {
      if (await slugIsTaken(db, requestedSlug, data.id)) {
        return {
          ok: false,
          error: 'That blog URL is already in use.',
          fieldErrors: { slug: 'Choose a different URL — this one is already taken.' },
        };
      }
      nextSlug = requestedSlug;
    }

    const { error } = await db
      .from('blog_posts')
      .update({
        title: data.title,
        slug: nextSlug,
        author_name: data.authorName,
        excerpt: data.excerpt || null,
        content: safeContent,
        cover_image: data.coverImage || null,
        video_url: youtubeWatchUrl(data.videoUrl),
        focus_keyword: data.focusKeyword || null,
        seo_title: data.seoTitle || null,
        seo_description: data.seoDescription || null,
        tags: data.tags.length > 0 ? data.tags : null,
      })
      .eq('id', data.id)
      .eq('author_id', user.id);

    if (error) {
      if (error.code === '23505') {
        return {
          ok: false,
          error: 'That blog URL is already in use.',
          fieldErrors: { slug: 'Choose a different URL — this one is already taken.' },
        };
      }
      return { ok: false, error: error.message };
    }

    revalidatePath('/blog');
    revalidatePath(`/blog/${nextSlug}`);
    revalidatePath('/account/blog');
    revalidatePath('/admin/blog');
    return { ok: true, data: { id: data.id, slug: nextSlug } };
  }

  let slug: string;
  if (requestedSlug) {
    if (await slugIsTaken(db, requestedSlug)) {
      return {
        ok: false,
        error: 'That blog URL is already in use.',
        fieldErrors: { slug: 'Choose a different URL — this one is already taken.' },
      };
    }
    slug = requestedSlug;
  } else {
    slug = await uniqueSlug(db, data.title);
  }

  const { data: inserted, error } = await db
    .from('blog_posts')
    .insert({
      author_id: user.id,
      author_name: data.authorName,
      title: data.title,
      slug,
      excerpt: data.excerpt || null,
      content: safeContent,
      cover_image: data.coverImage || null,
      video_url: youtubeWatchUrl(data.videoUrl),
      focus_keyword: data.focusKeyword || null,
      seo_title: data.seoTitle || null,
      seo_description: data.seoDescription || null,
      tags: data.tags.length > 0 ? data.tags : null,
    })
    .select('id, slug')
    .single();

  if (error) {
    if (error.code === '23505') {
      return {
        ok: false,
        error: 'That blog URL is already in use.',
        fieldErrors: { slug: 'Choose a different URL — this one is already taken.' },
      };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath('/account/blog');
  revalidatePath('/admin/blog');
  return {
    ok: true,
    data: { id: (inserted as { id: string }).id, slug: (inserted as { slug: string }).slug },
  };
}
