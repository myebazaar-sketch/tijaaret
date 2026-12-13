import type { Metadata } from 'next';
import Link from 'next/link';
import { requireSeller } from '@/lib/auth/session';
import { listCategories } from '@/lib/queries/categories';
import { noIndexMetadata } from '@/lib/seo';
import { sellerHasListingAddress } from '@/lib/used';
import { ProductForm } from '@/components/seller/ProductForm';

export const metadata: Metadata = noIndexMetadata(
  'Add product',
  'Create a new product listing.',
  '/seller/dashboard/products/new',
);

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<{ type?: string | string[] }>;
}

export default async function NewProductPage({ searchParams }: PageProps) {
  const { user, seller } = await requireSeller();
  const categories = await listCategories();
  const params = await searchParams;
  const type = Array.isArray(params.type) ? params.type[0] : params.type;
  const hasAddress = sellerHasListingAddress(seller);
  // Used mode is only pre-selected when the store can actually publish one.
  const isUsed = type === 'used' && hasAddress;

  return (
    <div className="space-y-6">
      <div>
        <nav aria-label="Breadcrumb" className="text-xs text-ink-mute">
          <ol className="flex items-center gap-2">
            <li>
              <Link href="/seller/dashboard/products" className="hover:text-brand-700">
                My products
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li className="font-medium text-ink">{isUsed ? 'Sell a used item' : 'Add product'}</li>
          </ol>
        </nav>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">
          {isUsed ? 'Sell a used item' : 'Add a product'}
        </h1>
        <p className="mt-1 text-sm text-ink-mute">
          {isUsed
            ? 'Used items appear on the Used items marketplace — local pickup, no cart. New listings go to review before they appear publicly.'
            : 'New listings go to review before they appear publicly.'}
        </p>
      </div>

      {categories.length === 0 ? (
        <p className="card p-6 text-sm text-ink-soft">
          No categories exist yet. Run the category seed in <code>supabase/schema.sql</code>, then
          reload this page.
        </p>
      ) : (
        <ProductForm
          userId={user.id}
          storeName={seller.store_name}
          initialCondition={isUsed ? 'used' : 'new'}
          storeHasAddress={hasAddress}
          defaults={{
            sellingType: isUsed ? 'local_only' : (seller.default_selling_type ?? 'all_india'),
            city: seller.default_city ?? seller.city ?? '',
            address: seller.default_local_address ?? '',
          }}
          categories={categories.map((category) => ({
            id: category.id,
            name: category.name,
            slug: category.slug,
          }))}
        />
      )}
    </div>
  );
}
