import Link from 'next/link';
import Image from 'next/image';
import { youtubeThumbnailUrl } from '@/lib/youtube';
import type { BlogPostSummary } from '@/lib/queries/blog';

/** Blog card used on /blog and account/admin previews. */
export function BlogCard({ post }: { post: BlogPostSummary }) {
  const cover = post.cover_image ?? youtubeThumbnailUrl(post.video_url);
  const date = post.published_at ?? post.created_at;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-stone-200 bg-white transition-shadow hover:shadow-md">
      <Link href={`/blog/${post.slug}`} className="relative block aspect-[16/9] overflow-hidden bg-stone-100">
        {cover ? (
          <Image
            src={cover}
            alt=""
            fill
            sizes="(max-width: 768px) 100vw, 33vw"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <span className="grid h-full place-items-center bg-gradient-to-br from-brand-700 to-brand-500 text-3xl font-bold text-white/80">
            T
          </span>
        )}
        {post.video_url && (
          <span className="absolute bottom-2 right-2 rounded-full bg-black/70 px-2 py-1 text-[10px] font-bold text-white">
            ▶ Video
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col p-4">
        {post.tags && post.tags.length > 0 && (
          <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-700">
            {post.tags[0]}
          </p>
        )}
        <h3 className="mt-1 line-clamp-2 text-base font-bold leading-snug text-ink">
          <Link href={`/blog/${post.slug}`} className="hover:text-brand-700">
            {post.title}
          </Link>
        </h3>
        {post.excerpt && (
          <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-mute">{post.excerpt}</p>
        )}

        <div className="mt-auto pt-4 text-xs text-ink-mute">
          <span className="font-medium text-ink-soft">{post.author_name}</span>
          {post.seller && (
            <>
              {' · '}
              <Link href={`/seller/${post.seller.store_slug}`} className="text-brand-700 hover:underline">
                {post.seller.store_name}
              </Link>
            </>
          )}
          {' · '}
          {new Date(date).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })}
        </div>
      </div>
    </article>
  );
}
