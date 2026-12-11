import type { Metadata } from 'next';
import Link from 'next/link';
import { requireSeller } from '@/lib/auth/session';
import { listCategories } from '@/lib/queries/categories';
import { noIndexMetadata } from '@/lib/seo';
import { ProductForm } from '@/components/seller/ProductForm';

export const metadata: Metadata = noIndexMetadata(
  'Add product',
  'Create a new product listing.',
  '/seller/dashboard/products/new',
);

export const dynamic = 'force-dynamic';

export default async function NewProductPage() {
  const { user, seller } = await requireSeller();
  const categories = await listCategories();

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
            <li className="font-medium text-ink">Add product</li>
          </ol>
        </nav>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">Add a product</h1>
        <p className="mt-1 text-sm text-ink-mute">
          New listings go to review before they appear publicly.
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
          defaults={{
            sellingType: seller.default_selling_type ?? 'all_india',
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
