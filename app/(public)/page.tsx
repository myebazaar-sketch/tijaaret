import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { buildMetadata } from '@/lib/seo';
import { env } from '@/lib/env';
import { listActiveBanners } from '@/lib/queries/banners';
import { listCategoriesWithCounts } from '@/lib/queries/categories';
import { listProducts } from '@/lib/queries/products';
import { listApprovedSellers } from '@/lib/queries/sellers';
import { ProductCard } from '@/components/product/ProductCard';
import { EmptyState } from '@/components/ui/EmptyState';

/** ISR: revalidate every 5 minutes instead of hitting the DB on every visit. */
export const revalidate = 300;

export const metadata: Metadata = buildMetadata({
  title: `${env.siteName}.com - ${env.siteTagline}`,
  absoluteTitle: `${env.siteName}.com - ${env.siteTagline}`,
  description:
    'Shop fashion, grocery, home, beauty, electronics and more from verified sellers across ' +
    'India. Fair prices, secure checkout, fast delivery.',
  path: '/',
  keywords: [
    'online marketplace india',
    'multi seller marketplace',
    'buy online india',
    'verified sellers',
    'fashion online',
    'grocery online',
  ],
});

export default async function HomePage() {
  // Every query runs in parallel; each is RLS-filtered to public data.
  const [categories, latest, sellers, banners] = await Promise.all([
    listCategoriesWithCounts(),
    listProducts({ limit: 8, sort: 'newest' }),
    listApprovedSellers(6),
    listActiveBanners(1),
  ]);

  // Admin-managed hero. Falls back to the brand tagline block when empty.
  const hero = banners[0] ?? null;

  return (
    <>
      {/* ------------------------------- Hero ------------------------------- */}
      <section className="border-b border-stone-200 bg-gradient-to-b from-brand-50 to-white">
        <div
          className={`container-page grid gap-10 py-16 sm:py-24 ${
            hero?.image ? 'lg:grid-cols-2 lg:items-center' : ''
          }`}
        >
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-700">
              {hero?.title ?? `${env.siteName}.com`}
            </p>
            <h1 className="mt-3 text-3xl font-bold leading-tight tracking-tight text-ink sm:text-5xl">
              Niyat Saaf, Deal Laajawab.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-ink-soft sm:text-lg">
              Trusted sellers. Honest prices. Har deal mein barakah.
            </p>
            {hero?.subtitle && (
              <p className="mt-2 text-sm font-medium text-gold-700">{hero.subtitle}</p>
            )}

            {/* Plain HTML form: works without JavaScript and is crawlable. */}
            <form action="/search" method="get" className="mt-8 flex max-w-xl gap-2">
              <label htmlFor="hero-q" className="sr-only">
                Search products
              </label>
              <input
                id="hero-q"
                name="q"
                type="search"
                placeholder="Search for products, brands and stores…"
                className="input"
              />
              <button type="submit" className="btn-primary shrink-0">
                Search
              </button>
            </form>

            <p className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-mute">
              <span className="inline-flex items-center gap-1.5">
                <span className="text-brand-600" aria-hidden>
                  ✓
                </span>
                Verified sellers
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="text-brand-600" aria-hidden>
                  ✓
                </span>
                Fair, transparent pricing
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="text-brand-600" aria-hidden>
                  ✓
                </span>
                Shipped across India
              </span>
            </p>

            {hero?.link && hero.button_text && (
              <Link href={hero.link} className="btn-gold mt-6 inline-flex px-6 py-3">
                {hero.button_text}
              </Link>
            )}
          </div>

          {hero?.image && (
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-stone-200 bg-stone-100 shadow-sm">
              <Image
                src={hero.image}
                alt={hero.title}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
              />
            </div>
          )}
        </div>
      </section>

      {/* ----------------------------- Categories --------------------------- */}
      <section className="container-page py-12">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-xl font-bold tracking-tight text-ink">Shop by category</h2>
          <Link href="/search" className="text-sm font-medium text-brand-700 hover:underline">
            View all products
          </Link>
        </div>

        {categories.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title="No categories yet"
              description="Run the category seed in supabase/schema.sql and they will appear here automatically."
            />
          </div>
        ) : (
          <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {categories.map((category) => (
              <li key={category.id}>
                <Link
                  href={`/category/${category.slug}`}
                  className="flex h-full flex-col justify-between rounded-xl border border-stone-200 bg-white p-4 transition-colors hover:border-brand-300 hover:bg-brand-50"
                >
                  <span className="text-sm font-semibold text-ink">{category.name}</span>
                  <span className="mt-6 text-xs text-ink-mute">
                    {category.product_count} {category.product_count === 1 ? 'product' : 'products'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ---------------------------- New arrivals -------------------------- */}
      <section className="container-page py-6">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-xl font-bold tracking-tight text-ink">New arrivals</h2>
          <Link href="/search" className="text-sm font-medium text-brand-700 hover:underline">
            See more
          </Link>
        </div>

        {latest.items.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title="No products listed yet"
              description="Listings appear here as soon as a seller publishes a product and it is approved."
              action={{ href: '/seller/register', label: 'Be the first seller' }}
            />
          </div>
        ) : (
          <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {latest.items.map((product) => (
              <li key={product.id}>
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ------------------------------ Sellers ----------------------------- */}
      {sellers.length > 0 && (
        <section className="container-page py-12">
          <h2 className="text-xl font-bold tracking-tight text-ink">Verified stores</h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sellers.map((seller) => (
              <li key={seller.id}>
                <Link
                  href={`/seller/${seller.store_slug}`}
                  className="flex items-center gap-4 rounded-xl border border-stone-200 bg-white p-4 transition-colors hover:border-brand-300"
                >
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-100 text-sm font-bold text-brand-800">
                    {seller.store_name.charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ink">
                      {seller.store_name}
                    </span>
                    <span className="block truncate text-xs text-ink-mute">
                      {[seller.city, seller.state].filter(Boolean).join(', ') || 'India'}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* --------------------------- Seller CTA ----------------------------- */}
      <section className="container-page pb-16">
        <div className="rounded-2xl border border-brand-200 bg-brand-600 px-6 py-10 text-white sm:px-10">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="text-xl font-bold sm:text-2xl">Sell on {env.siteName}.</h2>
              <p className="mt-2 text-sm leading-relaxed text-brand-50">
                Open your store, list your products and reach buyers across India. Stores are
                reviewed before going live, so buyers know every seller is verified.
              </p>
            </div>
            <Link
              href="/seller/register"
              className="btn inline-flex bg-white px-6 py-3 text-brand-700 hover:bg-brand-50"
            >
              Start selling
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
