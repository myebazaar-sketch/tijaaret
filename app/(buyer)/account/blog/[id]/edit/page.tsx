import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getCurrentProfile, requireUser } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getAuthorBlogPost } from '@/lib/queries/blog';
import { noIndexMetadata } from '@/lib/seo';
import { BlogForm } from '@/components/blog/BlogForm';

export const metadata: Metadata = noIndexMetadata(
  'Edit blog post',
  'Edit your blog submission.',
  '/account/blog',
);

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EditBlogPostPage({ params }: PageProps) {
  const { id } = await params;
  const user = await requireUser(`/account/blog/${id}/edit`);

  const db = await createSupabaseServerClient();
  const post = await getAuthorBlogPost(db, id, user.id);
  if (!post) notFound();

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
            <li className="max-w-[18rem] truncate font-medium text-ink">{post.title}</li>
          </ol>
        </nav>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">Edit post</h1>
        <p className="mt-1 text-sm text-ink-mute">
          Saving sends the post back for review before it appears publicly.
        </p>
      </div>

      <BlogForm
        userId={user.id}
        defaultAuthorName={profile?.name ?? user.email ?? ''}
        post={post}
      />
    </div>
  );
}
