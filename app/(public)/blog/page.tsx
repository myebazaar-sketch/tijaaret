import type { Metadata } from 'next';
import Link from 'next/link';
import { buildMetadata } from '@/lib/seo';
import { env } from '@/lib/env';
import { listApprovedBlogPosts } from '@/lib/queries/blog';
import { BlogCard } from '@/components/blog/BlogCard';
import { EmptyState } from '@/components/ui/EmptyState';

export const metadata: Metadata = buildMetadata({
  title: `Blog | ${env.siteName}.com`,
  description:
    'Practical guides, buying advice and store stories from verified sellers on Tijaaret.',
  path: '/blog',
});

export const revalidate = 300;

interface PageProps {
  searchParams: Promise<{ page?: string }>;
}

const PAGE_SIZE = 12;

export default async function BlogPage({ searchParams }: PageProps) {
  const { page } = await searchParams;
  const current = Math.max(1, Number(page) || 1);
  const offset = (current - 1) * PAGE_SIZE;

  const { items, total } = await listApprovedBlogPosts({ limit: PAGE_SIZE, offset });
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="container-page max-w-6xl py-10 sm:py-14">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-700">
          {env.siteName} Blog
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          Real guidance. Honest experience.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-soft">
          Buying guides, product know-how and stories from verified sellers and buyers.
        </p>
      </div>

      <div className="mt-10">
        {items.length === 0 ? (
          <EmptyState
            title="No published posts yet"
            description="Approved community posts will appear here."
            action={{ href: '/account/blog', label: 'Write the first post' }}
          />
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((post) => (
              <BlogCard key={post.id} post={post} />
            ))}
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <nav aria-label="Blog pagination" className="mt-10 flex items-center justify-between">
          {current > 1 ? (
            <Link
              href={current === 2 ? '/blog' : `/blog?page=${current - 1}`}
              className="btn-secondary !py-2 !text-xs"
            >
              ← Newer posts
            </Link>
          ) : (
            <span />
          )}
          <span className="text-xs text-ink-mute">
            Page {current} of {totalPages}
          </span>
          {current < totalPages ? (
            <Link href={`/blog?page=${current + 1}`} className="btn-secondary !py-2 !text-xs">
              Older posts →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </div>
  );
}
