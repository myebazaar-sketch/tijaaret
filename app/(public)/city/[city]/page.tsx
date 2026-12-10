import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { absoluteUrl, buildMetadata, truncate } from '@/lib/seo';
import { getLocalCities, listLocalProducts } from '@/lib/queries/products';
import { listLocalSellers } from '@/lib/queries/sellers';
import { cityFromSlug, citySlug } from '@/lib/local';
import { ProductCard } from '@/components/product/ProductCard';
import { StarRating } from '@/components/common/StarRating';
import { BreadcrumbJsonLd, JsonLd } from '@/components/JsonLd';
import { EmptyState, PageHeader } from '@/components/ui/EmptyState';
import type { JsonLdObject } from '@/lib/seo';
import type { ProductWithRelations, PublicSeller } from '@/lib/types';
import { initials } from '@/lib/utils';

/**
 * Local SEO landing page — /city/gurugram, /city/delhi, …
 *
 * Server Component. Every value comes from Supabase (approved listings and
 * stores only); unknown city slugs return a 404 so search engines are never
 * given thin, empty pages.
 */

export const revalidate = 600;

interface PageProps {
  params: Promise<{ city: string }>;
}

/** Pre-render the cities that currently have local listings. */
export async function generateStaticParams() {
  const cities = await getLocalCities(200);
  return cities.map((city) => ({ city: citySlug(city) }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { city } = await params;
  const name = cityFromSlug(city);

  return buildMetadata({
    // Exact format from the brief.
    title: `Shop Local in ${name} | Tijaaret - Niyat Saaf, Deal Laajawab`,
    absoluteTitle: `Shop Local in ${name} | Tijaaret - Niyat Saaf, Deal Laajawab`,
    description: `Buy from trusted local sellers in ${name}. Pickup, local delivery and honest deals.`,
    path: `/city/${citySlug(name)}`,
  });
}

/** ItemList of products + ItemList of stores, plus the page itself. */
function cityJsonLd(name: string, products: ProductWithRelations[], sellers: PublicSeller[]) {
  const url = absoluteUrl(`/city/${citySlug(name)}`);

  const page: JsonLdObject = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${url}#page`,
    name: `Shop Local in ${name}`,
    description: truncate(
      `Buy from trusted local sellers in ${name}. Pickup, local delivery and honest deals.`,
    ),
    url,
    about: { '@type': 'Place', name },
    isPartOf: { '@id': `${absoluteUrl('/')}#website` },
  };

  const productList: JsonLdObject = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    '@id': `${url}#products`,
    name: `Local Products in ${name}`,
    numberOfItems: products.length,
    itemListElement: products.slice(0, 20).map((product, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: product.name,
      url: absoluteUrl(`/product/${product.slug}`),
    })),
  };

  const sellerList: JsonLdObject = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    '@id': `${url}#sellers`,
    name: `Local Sellers in ${name}`,
    numberOfItems: sellers.length,
    itemListElement: sellers.slice(0, 20).map((seller, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      item: {
        '@type': 'Store',
        name: seller.store_name,
        url: absoluteUrl(`/seller/${seller.store_slug}`),
        image: seller.logo ? absoluteUrl(seller.logo) : undefined,
        address: {
          '@type': 'PostalAddress',
          addressLocality: seller.city ?? name,
          addressRegion: seller.state ?? undefined,
          addressCountry: 'IN',
        },
        ...(seller.rating > 0
          ? {
              aggregateRating: {
                '@type': 'AggregateRating',
                ratingValue: Number(seller.rating).toFixed(1),
                reviewCount: 1,
              },
            }
          : {}),
      },
    })),
  };

  return [page, productList, sellerList];
}

export default async function CityPage({ params }: PageProps) {
  const { city } = await params;
  const name = cityFromSlug(city);

  // One clean, lowercase URL per city.
  if (citySlug(name) !== city) {
    permanentRedirect(`/city/${citySlug(name)}`);
  }

  const [products, sellers] = await Promise.all([
    listLocalProducts(name, 48),
    listLocalSellers(name, 12),
  ]);

  // No local activity yet: do not publish an empty page.
  if (products.length === 0 && sellers.length === 0) notFound();

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', path: '/' },
          { name: `Shop Local in ${name}` },
        ]}
      />
      <JsonLd data={cityJsonLd(name, products, sellers)} />

      <PageHeader
        eyebrow="Local marketplace"
        title={`Shop Local in ${name}`}
        description={`Niyat Saaf, Deal Laajawab - from sellers near you.`}
      >
        <nav aria-label="Breadcrumb" className="mt-6 text-xs text-ink-mute">
          <ol className="flex items-center gap-2">
            <li>
              <Link href="/" className="hover:text-brand-700">
                Home
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li className="font-medium text-ink">{name}</li>
          </ol>
        </nav>
      </PageHeader>

      <div className="container-page space-y-14 py-10">
        {/* ------------------------- Local sellers ------------------------- */}
        <section aria-labelledby="local-sellers-heading">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="local-sellers-heading" className="text-lg font-bold text-ink">
              Local Sellers in {name}
            </h2>
            {sellers.length > 0 && (
              <span className="text-xs text-ink-mute">
                {sellers.length} {sellers.length === 1 ? 'store' : 'stores'}
              </span>
            )}
          </div>

          {sellers.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-6 py-8 text-sm text-ink-mute">
              No stores have listed a pickup point in {name} yet. Local listings below are still
              open for delivery.
            </p>
          ) : (
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {sellers.map((seller) => (
                <li key={seller.id}>
                  <Link
                    href={`/seller/${seller.store_slug}`}
                    className="group flex h-full items-center gap-4 rounded-xl border border-stone-200 bg-white p-4 transition-shadow hover:shadow-md"
                  >
                    <span className="relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full border border-stone-200 bg-brand-50 text-sm font-bold text-brand-800">
                      {seller.logo ? (
                        <Image
                          src={seller.logo}
                          alt={`${seller.store_name} logo`}
                          fill
                          sizes="56px"
                          className="object-cover"
                        />
                      ) : (
                        initials(seller.store_name)
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-ink group-hover:text-brand-700">
                        {seller.store_name}
                      </span>
                      <span className="mt-0.5 block text-xs text-ink-mute">
                        {seller.city ?? name}
                        {seller.state ? `, ${seller.state}` : ''}
                      </span>
                      <StarRating value={Number(seller.rating)} className="mt-1" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <p className="mt-4 text-xs">
            <Link href="/become-a-seller" className="font-medium text-brand-700 hover:underline">
              Sell locally in {name} on Tijaaret →
            </Link>
          </p>
        </section>

        {/* ------------------------ Local products ------------------------- */}
        <section aria-labelledby="local-products-heading">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="local-products-heading" className="text-lg font-bold text-ink">
              Local Products in {name}
            </h2>
            {products.length > 0 && (
              <span className="text-xs text-ink-mute">
                {products.length} {products.length === 1 ? 'product' : 'products'}
              </span>
            )}
          </div>

          {products.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No local products yet"
                description={`Local sellers in ${name} have not listed anything yet. Browse the full catalogue in the meantime.`}
                action={{ href: '/search', label: 'Browse the catalogue' }}
              />
            </div>
          ) : (
            <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {products.map((product) => (
                <li key={product.id}>
                  <ProductCard product={product} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
