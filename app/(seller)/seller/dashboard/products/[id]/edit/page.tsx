import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireSeller } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { getSellerProductById } from '@/lib/queries/products';
import { listCategories } from '@/lib/queries/categories';
import { sellerHasListingAddress } from '@/lib/used';
import { noIndexMetadata } from '@/lib/seo';
import { ProductForm } from '@/components/seller/ProductForm';

export const metadata: Metadata = noIndexMetadata(
  'Edit product',
  'Edit an existing product listing.',
  '/seller/dashboard/products',
);

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EditProductPage({ params }: PageProps) {
  const { id } = await params;
  const { user, seller } = await requireSeller();

  const supabase = await createSupabaseServerClient();
  // RLS only exposes this store's rows, so another seller's id returns null.
  const product = await getSellerProductById(supabase, id);

  if (!product || product.seller_id !== seller.id) notFound();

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
            <li className="max-w-[18rem] truncate font-medium text-ink">{product.name}</li>
          </ol>
        </nav>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">Edit product</h1>
        <p className="mt-1 text-sm text-ink-mute">
          Update details, description formatting and the SEO fields below.
        </p>
      </div>

      <ProductForm
        userId={user.id}
        storeName={seller.store_name}
        product={product}
        storeHasAddress={sellerHasListingAddress(seller)}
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
    </div>
  );
}
