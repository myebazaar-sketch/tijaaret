import Link from 'next/link';
import type { Metadata } from 'next';
import { requireUser } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { listAuthorBlogPosts } from '@/lib/queries/blog';
import { noIndexMetadata } from '@/lib/seo';

export const metadata: Metadata = noIndexMetadata(
  'My blog posts',
  'Write and track your blog submissions.',
  '/account/blog',
);

export const dynamic = 'force-dynamic';

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-gold-50 text-gold-800',
  approved: 'bg-brand-50 text-brand-800',
  rejected: 'bg-red-50 text-red-700',
};

export default async function AccountBlogPage() {
  const user = await requireUser('/account/blog');
  const db = await createSupabaseServerClient();
  const posts = await listAuthorBlogPosts(db, user.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">My blog posts</h1>
          <p className="mt-1 text-sm text-ink-mute">
            Write a post, add a cover image and submit it for review.
          </p>
        </div>
        <Link href="/account/blog/new" className="btn-primary !py-2 !text-xs">
          Write a post
        </Link>
      </div>

      {posts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 px-6 py-14 text-center">
          <p className="text-base font-semibold text-ink">No posts yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-mute">
            Share a buying guide, product experience or store story. Every post is reviewed before
            it appears publicly.
          </p>
          <Link href="/account/blog/new" className="btn-primary mt-6">
            Write your first post
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {posts.map((post) => (
            <li key={post.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-ink">{post.title}</h2>
                    <span
                      className={`badge capitalize ${
                        STATUS_STYLES[post.status] ?? 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {post.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-ink-mute">
                    {new Date(post.created_at).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                    {' · '}
                    /blog/{post.slug}
                  </p>
                  {post.excerpt && (
                    <p className="mt-2 line-clamp-2 text-sm text-ink-soft">{post.excerpt}</p>
                  )}
                  {post.rejection_note && (
                    <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                      {post.rejection_note}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-3 text-xs font-semibold">
                  {post.status === 'approved' && (
                    <Link
                      href={`/blog/${post.slug}`}
                      className="text-brand-700 hover:underline"
                    >
                      View
                    </Link>
                  )}
                  <Link
                    href={`/account/blog/${post.id}/edit`}
                    className="text-ink-soft hover:text-ink"
                  >
                    Edit
                  </Link>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
