import Image from 'next/image';
import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { listPendingBlogPosts } from '@/lib/queries/blog';
import { noIndexMetadata } from '@/lib/seo';
import { BlogModerationActions } from '@/components/admin/BlogModerationActions';

export const metadata: Metadata = noIndexMetadata(
  'Blog approvals',
  'Review community blog submissions.',
  '/admin/blog',
);

export const dynamic = 'force-dynamic';

export default async function AdminBlogPage() {
  await requireAdmin();

  const db = await createSupabaseServerClient();
  const posts = await listPendingBlogPosts(db);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Blog approvals</h1>
        <p className="mt-1 text-sm text-ink-mute">
          Approved posts appear on /blog and in the sitemap. Rejected posts return to the author
          with your note.
        </p>
      </div>

      {posts.length === 0 ? (
        <p className="card px-4 py-10 text-center text-sm text-ink-mute">
          No blog posts waiting for review.
        </p>
      ) : (
        <ul className="space-y-3">
          {posts.map((post) => (
            <li key={post.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 gap-3">
                  <span className="relative h-20 w-32 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-stone-100">
                    {post.cover_image ? (
                      <Image
                        src={post.cover_image}
                        alt=""
                        fill
                        sizes="128px"
                        className="object-cover"
                      />
                    ) : (
                      <span className="grid h-full place-items-center text-xs text-ink-mute">
                        No cover
                      </span>
                    )}
                  </span>

                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-ink">{post.title}</h2>
                    <p className="mt-1 text-xs text-ink-mute">
                      By {post.author_name} ·{' '}
                      {new Date(post.created_at).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>
                    {post.excerpt && (
                      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-soft">
                        {post.excerpt}
                      </p>
                    )}
                    {post.tags && post.tags.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {post.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-600"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <BlogModerationActions postId={post.id} postTitle={post.title} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
