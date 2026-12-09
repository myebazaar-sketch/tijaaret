import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/seo';
import { getCategorySlugs } from '@/lib/queries/categories';
import { getProductSlugs } from '@/lib/queries/products';
import { getSellerSlugs } from '@/lib/queries/sellers';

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
  const [products, categories, sellers] = await Promise.all([
    getProductSlugs(),
    getCategorySlugs(),
    getSellerSlugs(),
  ]);

  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: absoluteUrl('/'), lastModified: now, changeFrequency: 'daily', priority: 1 },
    {
      url: absoluteUrl('/become-a-seller'),
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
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

  const productRoutes: MetadataRoute.Sitemap = products.map((product) => ({
    url: absoluteUrl(`/product/${product.slug}`),
    lastModified: product.updated_at ? new Date(product.updated_at) : now,
    changeFrequency: 'weekly',
    priority: 0.9,
  }));

  return [...staticRoutes, ...categoryRoutes, ...sellerRoutes, ...productRoutes];
}
