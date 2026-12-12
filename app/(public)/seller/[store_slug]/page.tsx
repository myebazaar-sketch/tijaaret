import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { buildMetadata } from '@/lib/seo';
import { env } from '@/lib/env';
import { getSellerBySlug, getSellerSlugs } from '@/lib/queries/sellers';
import { getSellerRatingSummary } from '@/lib/queries/reviews';
import { listProducts } from '@/lib/queries/products';
import { ProductCard } from '@/components/product/ProductCard';
import { StarRating } from '@/components/common/StarRating';
import { BreadcrumbJsonLd, SellerJsonLd } from '@/components/JsonLd';
import { EmptyState } from '@/components/ui/EmptyState';

export const revalidate = 600;

interface PageProps {
  params: Promise<{ store_slug: string }>;
}

export async function generateStaticParams() {
  const sellers = await getSellerSlugs(100);
  return sellers.map(({ store_slug }) => ({ store_slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { store_slug } = await params;
  const seller = await getSellerBySlug(store_slug);

  // Unapproved (or missing) stores are a hard 404 — nothing to index.
  if (!seller) {
    return buildMetadata({
      title: 'Store not found',
      description: 'This store does not exist or is not yet approved.',
      path: `/seller/${store_slug}`,
      noIndex: true,
    });
  }

  // Exact title format from the spec: "[Store Name] | Shop Online on Tijaaret.com"
  const title = `${seller.store_name} | Shop Online on ${env.siteName}.com`;

  return buildMetadata({
    title,
    absoluteTitle: title,
    description:
      seller.description ||
      `Shop online from ${seller.store_name}${seller.city ? `, ${seller.city}` : ''} on ${env.siteName}. Verified seller with secure checkout.`,
    path: `/seller/${seller.store_slug}`,
    image: seller.banner ?? seller.logo,
    type: 'profile',
  });
}

export default async function SellerPage({ params }: PageProps) {
  const { store_slug } = await params;
  const seller = await getSellerBySlug(store_slug);
  // Public query only returns approved stores -> anything else is a 404.
  if (!seller) notFound();

  const [{ items, total }, ratingSummary] = await Promise.all([
    listProducts({ sellerId: seller.id, limit: 48 }),
    getSellerRatingSummary(seller.id),
  ]);

  return (
    <>
      <SellerJsonLd seller={seller} />
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', path: '/' },
          { name: seller.store_name },
        ]}
      />

      <div className="container-page max-w-5xl">
        {/* ----------------------------- Banner ----------------------------- */}
        {/* 3:1 on phones, 4:1 from sm — the same box the seller is told to
            export (1600 × 400 px), so artwork is never cropped on desktop. */}
        <div className="relative mx-auto mt-6 aspect-[3/1] w-full overflow-hidden rounded-2xl border border-stone-200 bg-gradient-to-r from-brand-700 via-brand-600 to-brand-500 sm:aspect-[4/1]">
          {seller.banner && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={seller.banner}
              alt={`${seller.store_name} banner`}
              className="h-full w-full object-cover"
            />
          )}
        </div>

        {/* --------------------------- Store header ------------------------- */}
        <div className="mx-auto mt-4 w-full rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl border border-stone-200 bg-brand-100 text-2xl font-bold text-brand-800">
              {seller.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={seller.logo}
                  alt={`${seller.store_name} logo`}
                  className="h-full w-full object-cover"
                />
              ) : (
                seller.store_name.charAt(0).toUpperCase()
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                  {seller.store_name}
                </h1>
                <span className="badge gap-1 border border-brand-200 bg-brand-50 text-brand-800">
                  <span aria-hidden>✓</span> Verified Seller
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-mute">
                <span>{[seller.city, seller.state].filter(Boolean).join(', ') || 'India'}</span>
                {ratingSummary.count > 0 && (
                  <StarRating value={ratingSummary.average} count={ratingSummary.count} />
                )}
                <span>
                  {total} {total === 1 ? 'product' : 'products'}
                </span>
              </div>
            </div>
          </div>

          {seller.description && (
            <p className="mt-4 border-t border-stone-100 pt-4 text-sm leading-relaxed text-ink-soft">
              {seller.description}
            </p>
          )}
        </div>

        <section className="py-8 sm:py-10">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-lg font-bold text-ink">Products</h2>
            <p className="text-sm text-ink-mute">
              {total} {total === 1 ? 'item' : 'items'}
            </p>
          </div>

          <div className="mt-6">
            {items.length === 0 ? (
              <EmptyState
                title="No products yet"
                description="This store has not published any approved products."
                action={{ href: '/search', label: 'Browse other stores' }}
              />
            ) : (
              <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {items.map((product) => (
                  <li key={product.id}>
                    <ProductCard product={product} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <nav aria-label="Breadcrumb" className="pb-10 text-xs text-ink-mute">
          <ol className="flex items-center gap-2">
            <li>
              <Link href="/" className="hover:text-brand-700">
                Home
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li className="font-medium text-ink">{seller.store_name}</li>
          </ol>
        </nav>
      </div>
    </>
  );
}
