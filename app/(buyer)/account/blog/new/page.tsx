import Link from 'next/link';
import type { Metadata } from 'next';
import { getCurrentProfile, requireUser } from '@/lib/auth/session';
import { noIndexMetadata } from '@/lib/seo';
import { BlogForm } from '@/components/blog/BlogForm';

export const metadata: Metadata = noIndexMetadata(
  'Write a post',
  'Write a blog post for Tijaaret.',
  '/account/blog/new',
);

export const dynamic = 'force-dynamic';

export default async function NewBlogPostPage() {
  const user = await requireUser('/account/blog/new');
  const profile = await getCurrentProfile();

  return (
    <div className="space-y-6">
      <div>
        <nav aria-label="Breadcrumb" className="text-xs text-ink-mute">
          <ol className="flex items-center gap-2">
            <li>
              <Link href="/account/blog" className="hover:text-brand-700">
                My blog posts
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li className="font-medium text-ink">Write a post</li>
          </ol>
        </nav>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">Write a post</h1>
        <p className="mt-1 text-sm text-ink-mute">
          Publish under your own name or your store name. Posts are reviewed before going live.
        </p>
      </div>

      <BlogForm
        userId={user.id}
        defaultAuthorName={profile?.name ?? user.email ?? ''}
      />
    </div>
  );
}
