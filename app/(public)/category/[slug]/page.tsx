import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { buildMetadata } from '@/lib/seo';
import { getCategoryBySlug, getCategorySlugs } from '@/lib/queries/categories';
import { listProducts } from '@/lib/queries/products';
import { ProductCard } from '@/components/product/ProductCard';
import { LocalCityFilter } from '@/components/product/LocalCityFilter';
import { BreadcrumbJsonLd } from '@/components/JsonLd';
import { EmptyState, PageHeader } from '@/components/ui/EmptyState';

export const revalidate = 600;

interface PageProps {
  // Next.js 15: dynamic route params are async.
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ local?: string | string[]; city?: string | string[] }>;
}

function firstParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

/** Reads the "Local Only" filter from the URL, sanitised for the ILIKE query. */
function readLocalCity(
  searchParams: { local?: string | string[]; city?: string | string[] },
): string | null {
  const city = firstParam(searchParams.city).replace(/[%_]/g, '').trim().slice(0, 40);
  return firstParam(searchParams.local) === '1' && city ? city : null;
}

export async function generateStaticParams() {
  const slugs = await getCategorySlugs();
  return slugs.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);

  if (!category) {
    return buildMetadata({
      title: 'Category not found',
      description: 'This category does not exist or has been removed.',
      path: `/category/${slug}`,
      noIndex: true,
    });
  }

  return buildMetadata({
    title: `${category.name} — buy online`,
    description:
      category.description ||
      `Browse ${category.name.toLowerCase()} from verified independent sellers.`,
    path: `/category/${category.slug}`,
    image: category.image,
  });
}

export default async function CategoryPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();

  const localCity = readLocalCity(await searchParams);
  const { items, total } = await listProducts({
    categoryId: category.id,
    limit: 48,
    localCity,
  });

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', path: '/' },
          { name: category.name },
        ]}
      />

      <PageHeader
        eyebrow="Category"
        title={category.name}
        description={
          category.description ?? `${total} products in ${category.name.toLowerCase()}.`
        }
      >
        <nav aria-label="Breadcrumb" className="mt-6 text-xs text-ink-mute">
          <ol className="flex items-center gap-2">
            <li>
              <Link href="/" className="hover:text-brand-700">
                Home
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li className="font-medium text-ink">{category.name}</li>
          </ol>
        </nav>
      </PageHeader>

      <section className="container-page py-10">
        <div className="mb-6 space-y-4">
          <Suspense fallback={<div className="h-16 rounded-xl border border-stone-200" />}>
            <LocalCityFilter />
          </Suspense>
          <p className="text-sm text-ink-mute">
            {localCity ? `${total} local ${total === 1 ? 'product' : 'products'} in ${localCity}` : `${total} ${total === 1 ? 'product' : 'products'}`}
          </p>
        </div>

        {items.length === 0 ? (
          <EmptyState
            title={localCity ? `No local products in ${localCity} yet` : 'Nothing here yet'}
            description={
              localCity
                ? 'Try another city, or clear the filter to see every approved product in this category.'
                : 'No approved products in this category. Check back soon.'
            }
            action={{ href: '/search', label: 'Browse everything' }}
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
      </section>
    </>
  );
}
