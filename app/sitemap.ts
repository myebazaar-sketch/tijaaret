import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/seo';
import { citySlug } from '@/lib/local';
import { getCategorySlugs } from '@/lib/queries/categories';
import { getLocalCities, getProductSlugs } from '@/lib/queries/products';
import { getSellerSlugs } from '@/lib/queries/sellers';
import { getBlogSlugs } from '@/lib/queries/blog';

/**
 * Dynamic sitemap.
 *
 * Every product, store and category gets its own indexable URL straight from
 * Supabase — no dummy entries, no hard-coded lists. Unapproved/unlisted rows
 * are excluded by RLS on the anonymous client.
 *
 * Regenerated hourly (ISR); Google refetches /sitemap.xml on its own schedule.
 */
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, categories, sellers, cities, posts] = await Promise.all([
    getProductSlugs(),
    getCategorySlugs(),
    getSellerSlugs(),
    getLocalCities(),
    getBlogSlugs(),
  ]);

  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: absoluteUrl('/'), lastModified: now, changeFrequency: 'daily', priority: 1 },
    {
      url: absoluteUrl('/categories'),
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: absoluteUrl('/used'),
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: absoluteUrl('/become-a-seller'),
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    {
      url: absoluteUrl('/blog'),
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.6,
    },
    { url: absoluteUrl('/terms'), lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: absoluteUrl('/privacy'), lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: absoluteUrl('/returns'), lastModified: now, changeFrequency: 'yearly', priority: 0.4 },
    { url: absoluteUrl('/shipping'), lastModified: now, changeFrequency: 'yearly', priority: 0.4 },
    { url: absoluteUrl('/contact'), lastModified: now, changeFrequency: 'yearly', priority: 0.4 },
  ];

  const categoryRoutes: MetadataRoute.Sitemap = categories.map((category) => ({
    url: absoluteUrl(`/category/${category.slug}`),
    lastModified: category.updated_at ? new Date(category.updated_at) : now,
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  const sellerRoutes: MetadataRoute.Sitemap = sellers.map((seller) => ({
    url: absoluteUrl(`/seller/${seller.store_slug}`),
    lastModified: seller.updated_at ? new Date(seller.updated_at) : now,
    changeFrequency: 'weekly',
    priority: 0.7,
  }));

  // Local SEO: one landing page per city with live local listings.
  const cityRoutes: MetadataRoute.Sitemap = cities.map((city) => ({
    url: absoluteUrl(`/city/${citySlug(city)}`),
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.6,
  }));

  const productRoutes: MetadataRoute.Sitemap = products.map((product) => ({
    url: absoluteUrl(`/product/${product.slug}`),
    lastModified: product.updated_at ? new Date(product.updated_at) : now,
    changeFrequency: 'weekly',
    priority: 0.9,
  }));

  const blogRoutes: MetadataRoute.Sitemap = posts.map((post) => ({
    url: absoluteUrl(`/blog/${post.slug}`),
    lastModified: post.updated_at ? new Date(post.updated_at) : now,
    changeFrequency: 'monthly',
    priority: 0.6,
  }));

  return [
    ...staticRoutes,
    ...categoryRoutes,
    ...sellerRoutes,
    ...cityRoutes,
    ...productRoutes,
    ...blogRoutes,
  ];
}
