import Image from 'next/image';
import Link from 'next/link';
import type { BlogPostSummary } from '@/lib/queries/blog';

/**
 * Compact blog strip at the very end of the page.
 *
 * Approved posts are used when the blog table has any; otherwise three brand
 * essays ship with the site so the section is never empty on day one.
 */
const FALLBACK_POSTS = [
  {
    title: 'Why Did We Need One More Seller Platform?',
    excerpt: 'Trust, not discount coupons, is what makes a marketplace worth returning to.',
    href: '/blog',
    image: '/blog-1.jpg',
  },
  {
    title: 'Local Seller Ki Taqat',
    excerpt: 'Aapke sheher ka dukaan-daar sabse bharosemand filter hai.',
    href: '/blog',
    image: '/blog-2.jpg',
  },
  {
    title: 'Halal Certified Ka Matlab Kya Hai?',
    excerpt: 'Certificate sirf sticker nahi — supply chain ka poora waada hai.',
    href: '/blog',
    image: '/blog-3.jpg',
  },
];

interface Teaser {
  title: string;
  excerpt: string;
  href: string;
  image: string;
}

function usableImage(src: string | null | undefined): string | null {
  if (!src) return null;
  return src.startsWith('http://') || src.startsWith('https://') || src.startsWith('/') ? src : null;
}

/** Authors sometimes append the site name to the post title ("Topic | Tijaaret"). */
function cleanTitle(title: string): string {
  const [head] = title.split('|');
  return head?.trim() || title;
}

/** Same essay may exist in the DB and in the launch set — compare loosely. */
function titleKey(title: string): string {
  return cleanTitle(title)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function toTeasers(posts: BlogPostSummary[]): Teaser[] {
  const fromDb = posts.slice(0, 3).map((post, index) => ({
    title: cleanTitle(post.title),
    excerpt: post.excerpt?.trim() || 'Read the full story on the Tijaaret blog.',
    href: `/blog/${post.slug}`,
    image: usableImage(post.cover_image) ?? `/blog-${index + 1}.jpg`,
  }));

  // The blog may have fewer than three approved posts on day one. Top the row
  // up with the launch essays so the section never looks half-built.
  const published = new Set(fromDb.map((post) => titleKey(post.title)));
  const extras = FALLBACK_POSTS.filter((post) => !published.has(titleKey(post.title)));

  return [...fromDb, ...extras].slice(0, 3);
}

export function BlogTeasers({ posts }: { posts: BlogPostSummary[] }) {
  const items = toTeasers(posts);

  return (
    <section aria-labelledby="blog-heading" className="border-t border-line bg-white py-7 sm:py-8">
      <div className="container-page">
        <div className="flex items-end justify-between gap-4">
          <h2 id="blog-heading" className="text-lg font-bold tracking-tight text-ink sm:text-xl">
            Tijaaret Ki Baatein
          </h2>
          <Link
            href="/blog"
            className="shrink-0 text-xs font-semibold text-brand-700 hover:underline sm:text-sm"
          >
            View All Blogs →
          </Link>
        </div>

        <ul className="mt-4 grid gap-3 md:grid-cols-3">
          {items.map((item) => (
            <li
              key={item.href + item.title}
              className="flex gap-3 rounded-xl border border-line bg-white p-2.5"
            >
              <span className="relative h-[72px] w-[96px] shrink-0 overflow-hidden rounded-lg bg-mist sm:h-[90px] sm:w-[120px]">
                <Image src={item.image} alt="" fill sizes="120px" className="object-cover" />
              </span>

              <div className="min-w-0 flex-1">
                <h3 className="line-clamp-2 text-[13px] font-semibold leading-snug text-ink">
                  <Link href={item.href} className="hover:text-brand-700">
                    {item.title}
                  </Link>
                </h3>
                <p className="mt-1 line-clamp-1 text-[11px] text-ink-mute">{item.excerpt}</p>
                <Link
                  href={item.href}
                  className="mt-1 inline-block text-[11px] font-semibold text-brand-700 hover:underline"
                >
                  Read More →
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
