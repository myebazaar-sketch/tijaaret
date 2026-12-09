import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo';
import { searchProducts } from '@/lib/queries/products';
import { ProductCard } from '@/components/product/ProductCard';
import { EmptyState } from '@/components/ui/EmptyState';

/**
 * Search results.
 *
 * Search pages are intentionally `noindex`: they are generated from arbitrary
 * query strings and would otherwise flood the index with thin duplicate pages.
 * Every result still links to a canonical, indexable product URL.
 */
export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<{ q?: string | string[] }>;
}

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const { q } = await searchParams;
  const term = firstParam(q).trim();

  return buildMetadata({
    title: term ? `Search results for “${term}”` : 'Search products',
    description: term
      ? `Products matching “${term}” on Tijaaret.`
      : 'Search products from verified sellers across India — fashion, grocery, home, beauty, electronics and more.',
    path: '/search',
    noIndex: true,
  });
}

export default async function SearchPage({ searchParams }: PageProps) {
  const { q } = await searchParams;
  const term = firstParam(q).trim();
  const results = term ? await searchProducts(term) : [];

  return (
    <div className="container-page py-10">
      <h1 className="text-2xl font-bold tracking-tight text-ink">
        {term ? `Results for “${term}”` : 'Search'}
      </h1>

      <form action="/search" method="get" className="mt-6 flex max-w-xl gap-2">
        <label htmlFor="q" className="sr-only">
          Search products
        </label>
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={term}
          placeholder="Search saffron, cardamom, garam masala…"
          className="input"
        />
        <button type="submit" className="btn-primary shrink-0">
          Search
        </button>
      </form>

      <div className="mt-8">
        {!term ? (
          <EmptyState
            title="Start typing to search"
            description="Search by product name or description. Only approved, in-catalogue products are searchable."
          />
        ) : results.length === 0 ? (
          <EmptyState
            title={`No products match “${term}”`}
            description="Try a shorter or more general term."
            action={{ href: '/', label: 'Back to home' }}
          />
        ) : (
          <>
            <p className="mb-6 text-sm text-ink-mute">
              {results.length} {results.length === 1 ? 'product' : 'products'} found
            </p>
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {results.map((product) => (
                <li key={product.id}>
                  <ProductCard product={product} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
