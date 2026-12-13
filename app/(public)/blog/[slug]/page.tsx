import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { absoluteUrl, buildMetadata } from '@/lib/seo';
import { env } from '@/lib/env';
import { getBlogPostBySlug, getBlogSlugs } from '@/lib/queries/blog';
import { descriptionToHtml, plainTextFromHtml } from '@/lib/rich-text';
import { BlogAuthorBox } from '@/components/blog/BlogAuthorBox';
import { YouTubeEmbed } from '@/components/blog/YouTubeEmbed';
import { ShareButton } from '@/components/share/ShareButton';
import { BlogPostJsonLd, BreadcrumbJsonLd } from '@/components/JsonLd';

export const revalidate = 300;

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  const posts = await getBlogSlugs(50);
  return posts.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getBlogPostBySlug(slug);

  if (!post) {
    return buildMetadata({
      title: 'Post not found',
      description: 'This blog post is unavailable.',
      path: `/blog/${slug}`,
      noIndex: true,
    });
  }

  const fallbackTitle = `${post.title} | ${env.siteName}.com`;
  const description =
    post.seo_description?.trim() ||
    post.excerpt ||
    plainTextFromHtml(post.content) ||
    `${post.title} — read on ${env.siteName}.com.`;

  return buildMetadata({
    title: fallbackTitle,
    absoluteTitle: post.seo_title?.trim() || fallbackTitle,
    description,
    path: `/blog/${post.slug}`,
    image: post.cover_image,
    type: 'article',
    keywords:
      [post.focus_keyword, ...(post.tags ?? [])].filter(Boolean).length > 0
        ? ([post.focus_keyword, ...(post.tags ?? [])].filter(Boolean) as string[])
        : undefined,
    publishedTime: post.published_at ?? post.created_at,
    modifiedTime: post.updated_at,
  });
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const post = await getBlogPostBySlug(slug);
  if (!post) notFound();

  const contentHtml = descriptionToHtml(post.content);

  return (
    <>
      <BlogPostJsonLd post={post} />
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', path: '/' },
          { name: 'Blog', path: '/blog' },
          { name: post.title },
        ]}
      />

      <article className="container-page max-w-3xl py-10 sm:py-14">
        <nav aria-label="Breadcrumb" className="text-xs text-ink-mute">
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <Link href="/" className="hover:text-brand-700">
                Home
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li>
              <Link href="/blog" className="hover:text-brand-700">
                Blog
              </Link>
            </li>
          </ol>
        </nav>

        {post.tags && post.tags.length > 0 && (
          <p className="mt-6 text-xs font-semibold uppercase tracking-widest text-brand-700">
            {post.tags[0]}
          </p>
        )}

        <h1 className="mt-2 text-3xl font-bold leading-tight tracking-tight text-ink sm:text-4xl">
          {post.title}
        </h1>

        {post.excerpt && (
          <p className="mt-4 text-base leading-relaxed text-ink-soft">{post.excerpt}</p>
        )}

        <div className="mt-6">
          <BlogAuthorBox post={post} />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-b border-stone-200 pb-6">
          <ShareButton
            className="!py-1.5 !text-xs"
            url={absoluteUrl(`/blog/${post.slug}`)}
            title={post.title}
            text={post.excerpt ?? `Read “${post.title}” on Tijaaret.`}
            image={post.cover_image ? absoluteUrl(post.cover_image) : null}
            tags={post.tags ?? []}
          />
        </div>

        {post.cover_image && (
          <div className="relative mt-6 aspect-[16/9] overflow-hidden rounded-2xl border border-stone-200 bg-stone-100">
            <Image
              src={post.cover_image}
              alt={post.title}
              fill
              priority
              sizes="(max-width: 768px) 100vw, 768px"
              className="object-cover"
            />
          </div>
        )}

        <YouTubeEmbed
          url={post.video_url}
          title={`${post.title} — video`}
          className="mt-6"
        />

        <div
          className="rich-text rich-text-article mt-8"
          // Stored HTML is sanitised on save and again by descriptionToHtml.
          dangerouslySetInnerHTML={{ __html: contentHtml }}
        />

        {post.tags && post.tags.length > 0 && (
          <div className="mt-10 border-t border-stone-200 pt-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">Tags</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {post.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-stone-200 bg-stone-50 px-3 py-1 text-xs font-medium text-ink-soft"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}
      </article>
    </>
  );
}
