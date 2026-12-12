import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo';
import { env } from '@/lib/env';
import { listCategoriesWithCounts } from '@/lib/queries/categories';
import { listProducts } from '@/lib/queries/products';
import { listApprovedSellers } from '@/lib/queries/sellers';
import { listApprovedBlogPosts } from '@/lib/queries/blog';
import { Hero } from '@/components/home/Hero';
import { TrustStrip } from '@/components/home/TrustStrip';
import { CategoryCircles } from '@/components/home/CategoryCircles';
import { TrendingProducts } from '@/components/home/TrendingProducts';
import { LocalSellers } from '@/components/home/LocalSellers';
import { WhyTijaaret } from '@/components/home/WhyTijaaret';
import { BlogTeasers } from '@/components/home/BlogTeasers';

/**
 * Homepage — a Server Component, so all copy and listings are in the initial
 * HTML for crawlers. ISR keeps it fast: the page is rebuilt every 5 minutes
 * instead of querying Supabase on every visit.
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
  const [categories, trending, sellers, blog] = await Promise.all([
    listCategoriesWithCounts(),
    listProducts({ limit: 8, sort: 'newest' }),
    listApprovedSellers(4),
    listApprovedBlogPosts({ limit: 3 }),
  ]);

  return (
    <>
      <Hero />
      <TrustStrip />
      <CategoryCircles categories={categories} />
      <TrendingProducts products={trending.items} />
      <LocalSellers sellers={sellers} />
      <WhyTijaaret />
      <BlogTeasers posts={blog.items} />
    </>
  );
}
