import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo';
import { env } from '@/lib/env';
import { getHomeSections } from '@/lib/queries/home';
import { listApprovedSellers } from '@/lib/queries/sellers';
import { listApprovedBlogPosts } from '@/lib/queries/blog';
import { Hero } from '@/components/home/Hero';
import { TrustStrip } from '@/components/home/TrustStrip';
import { CategoryCircles } from '@/components/home/CategoryCircles';
import { HomeBoxes } from '@/components/home/HomeBoxes';
import { CategoryDealCards } from '@/components/home/CategoryDealCards';
import { LocalSellers } from '@/components/home/LocalSellers';
import { WhyTijaaret } from '@/components/home/WhyTijaaret';
import { BlogTeasers } from '@/components/home/BlogTeasers';

/**
 * Homepage — a Server Component, so all copy and listings are in the initial
 * HTML for crawlers. ISR keeps it fast: the page is rebuilt every 5 minutes
 * instead of querying Supabase on every visit.
 *
 * Layout: hero -> category rail -> eight square product boxes (four per row,
 * four products each) -> category tiles -> trust content.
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
  const [sections, sellers, blog] = await Promise.all([
    getHomeSections(),
    listApprovedSellers(4),
    listApprovedBlogPosts({ limit: 3 }),
  ]);

  return (
    <>
      <Hero />
      <TrustStrip />
      <CategoryCircles categories={sections.categories} />

      <HomeBoxes
        boxes={[
          {
            id: 'under-199',
            title: 'Trending deals under ₹199',
            href: '/search',
            hrefLabel: 'Browse all',
            products: sections.under199,
          },
          {
            id: 'deals-for-you',
            title: 'Deals related to you',
            href: '/search',
            hrefLabel: 'See more',
            products: sections.deals,
          },
          {
            id: 'recommended',
            title: 'Recommended for you',
            href: '/search',
            hrefLabel: 'Explore',
            products: sections.recommended,
          },
          {
            id: 'best-sellers',
            title: 'Best sellers this week',
            href: '/search',
            hrefLabel: 'Shop bestsellers',
            products: sections.bestSellers,
          },
          {
            id: 'grocery',
            title: 'Grocery and gourmet food',
            href: sections.grocerySlug ? `/category/${sections.grocerySlug}` : '/categories',
            hrefLabel: 'Shop grocery',
            products: sections.grocery,
            emptyText: 'No grocery listings yet — sellers are stocking this shelf soon.',
          },
          {
            id: 'fashion',
            title: 'Clothing and fashion',
            href: sections.fashionSlug ? `/category/${sections.fashionSlug}` : '/categories',
            hrefLabel: 'Shop fashion',
            products: sections.fashion,
            emptyText: 'No clothing listings yet — new fashion is added every week.',
          },
          {
            id: 'under-499',
            title: 'Everyday value under ₹499',
            href: '/search',
            hrefLabel: 'See value picks',
            products: sections.under499,
          },
          {
            id: 'new-picks',
            title: 'New picks for you',
            href: '/search',
            hrefLabel: "See what's new",
            products: sections.newPicks,
          },
        ]}
      />

      <CategoryDealCards categories={sections.dealCategories} />

      <LocalSellers sellers={sellers} />
      <WhyTijaaret />
      <BlogTeasers posts={blog.items} />
    </>
  );
}
