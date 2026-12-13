import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo';
import { env } from '@/lib/env';
import { getHomeSections } from '@/lib/queries/home';
import { listApprovedSellers } from '@/lib/queries/sellers';
import { listApprovedBlogPosts } from '@/lib/queries/blog';
import { Hero } from '@/components/home/Hero';
import { TrustStrip } from '@/components/home/TrustStrip';
import { CategoryCircles } from '@/components/home/CategoryCircles';
import { ProductRail } from '@/components/home/ProductRail';
import { CategoryDealCards } from '@/components/home/CategoryDealCards';
import { LocalSellers } from '@/components/home/LocalSellers';
import { WhyTijaaret } from '@/components/home/WhyTijaaret';
import { BlogTeasers } from '@/components/home/BlogTeasers';

/**
 * Homepage — a Server Component, so all copy and listings are in the initial
 * HTML for crawlers. ISR keeps it fast: the page is rebuilt every 5 minutes
 * instead of querying Supabase on every visit.
 *
 * Layout: hero -> category rail -> six four-card shelves -> category tiles ->
 * trust content. Every shelf shows exactly four products.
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

      <ProductRail
        id="under-199"
        title="Trending deals under ₹199"
        subtitle="Everyday essentials and small wins, all at ₹199 or less."
        href="/search"
        hrefLabel="Browse all"
        products={sections.under199}
      />

      <ProductRail
        id="deals-for-you"
        title="Deals related to you"
        subtitle="The biggest price drops across the marketplace today."
        href="/search"
        hrefLabel="See more"
        products={sections.deals}
        tone="mist"
      />

      <ProductRail
        id="recommended"
        title="Recommended for you"
        subtitle="Top-rated listings from verified sellers."
        href="/search"
        hrefLabel="Explore"
        products={sections.recommended}
      />

      <ProductRail
        id="grocery"
        title="Grocery and gourmet food"
        subtitle="Pantry staples, spices, snacks and everyday cooking."
        href={sections.grocerySlug ? `/category/${sections.grocerySlug}` : '/categories'}
        hrefLabel="Shop grocery"
        products={sections.grocery}
        tone="mist"
        emptyText="No grocery listings yet — sellers are stocking this shelf soon."
      />

      <ProductRail
        id="fashion"
        title="Clothing and fashion"
        subtitle="Fashion and modest wear for the whole family."
        href={sections.fashionSlug ? `/category/${sections.fashionSlug}` : '/categories'}
        hrefLabel="Shop fashion"
        products={sections.fashion}
        emptyText="No clothing listings yet — new fashion is added every week."
      />

      <ProductRail
        id="new-picks"
        title="New picks for you"
        subtitle="Freshly approved listings, straight from the sellers."
        href="/search"
        hrefLabel="See what's new"
        products={sections.newPicks}
        tone="mist"
      />

      <CategoryDealCards categories={sections.dealCategories} />

      <LocalSellers sellers={sellers} />
      <WhyTijaaret />
      <BlogTeasers posts={blog.items} />
    </>
  );
}
