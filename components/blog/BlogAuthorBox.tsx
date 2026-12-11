import Link from 'next/link';
import type { BlogPostWithStore } from '@/lib/types';

/** Author block shown under a blog post. */
export function BlogAuthorBox({ post }: { post: BlogPostWithStore }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-800">
        {post.author_name.charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ink">{post.author_name}</p>
        {post.seller ? (
          <p className="text-xs text-ink-mute">
            Store owner ·{' '}
            <Link
              href={`/seller/${post.seller.store_slug}`}
              className="font-semibold text-brand-700 hover:underline"
            >
              Visit {post.seller.store_name}
            </Link>
          </p>
        ) : (
          <p className="text-xs text-ink-mute">Tijaaret contributor</p>
        )}
      </div>
      {post.published_at && (
        <p className="ml-auto text-xs text-ink-mute">
          {new Date(post.published_at).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })}
        </p>
      )}
    </div>
  );
}
