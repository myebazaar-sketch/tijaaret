import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo';
import { env } from '@/lib/env';
import { getHomeSections } from '@/lib/queries/home';
import { listApprovedSellers } from '@/lib/queries/sellers';
import { listApprovedBlogPosts } from '@/lib/queries/blog';
import { listActiveBanners } from '@/lib/queries/banners';
import { Hero } from '@/components/home/Hero';
import { TrustStrip } from '@/components/home/TrustStrip';
import { CategoryShowcase } from '@/components/home/CategoryShowcase';
import { LocalSellers } from '@/components/home/LocalSellers';
import { BrowseByCategory } from '@/components/home/BrowseByCategory';
import { WhyTijaaret } from '@/components/home/WhyTijaaret';
import { BlogTeasers } from '@/components/home/BlogTeasers';

/**
 * Homepage — a Server Component, so all copy and listings are in the initial
 * HTML for crawlers. ISR keeps it fast: the page is rebuilt every 5 minutes
 * instead of querying Supabase on every visit.
 *
 * Layout: banner carousel -> six category tiles -> category browser (text list
 * on the left, products on the right) -> trust content -> sellers row -> blog.
 */
export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  return buildMetadata({
    title: `${env.siteName}.com - ${env.siteTagline}`,
    absoluteTitle: `${env.siteName}.com - ${env.siteTagline}`,
    description:
      'Shop attars, dates and dry fruits, halal foods, modest wear, grocery, beauty and ' +
      'home essentials from verified sellers. Honest prices, COD and easy returns on Tijaaret.',
    path: '/',
    image: '/hero.jpg',
    keywords: [
      'attar online',
      'dates and dry fruits',
      'halal foods online',
      'modest wear',
      'grocery online india',
      'verified sellers',
      'local sellers',
      'tijaaret',
    ],
  });
}

export default async function HomePage() {
  // One parallel round-trip. Every query is RLS-filtered to public rows only.
  const [sections, sellers, blog, banners] = await Promise.all([
    getHomeSections(),
    listApprovedSellers(6),
    listApprovedBlogPosts({ limit: 3 }),
    listActiveBanners(5),
  ]);

  return (
    <>
      <Hero banners={banners} />
      <TrustStrip />
      <CategoryShowcase categories={sections.categories} />
      <BrowseByCategory shelves={sections.browseShelves} pool={sections.browsePool} />
      <WhyTijaaret />
      <LocalSellers sellers={sellers} />
      <BlogTeasers posts={blog.items} />
    </>
  );
}
