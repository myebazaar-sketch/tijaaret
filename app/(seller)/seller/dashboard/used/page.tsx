import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { requireSeller } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { listSellerProducts } from '@/lib/queries/products';
import { formatPrice, primaryImage } from '@/lib/utils';
import { sellerHasListingAddress } from '@/lib/used';
import { noIndexMetadata } from '@/lib/seo';
import { EmptyState } from '@/components/ui/EmptyState';
import { ProductRowActions } from '@/components/seller/ProductRowActions';

export const metadata: Metadata = noIndexMetadata(
  'My used items',
  'Manage your second-hand listings.',
  '/seller/dashboard/used',
);

export const dynamic = 'force-dynamic';

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-gold-50 text-gold-800',
  approved: 'bg-brand-50 text-brand-800',
  rejected: 'bg-red-50 text-red-700',
};

export default async function SellerUsedItemsPage() {
  const { seller } = await requireSeller();
  const supabase = await createSupabaseServerClient();
  const { items } = await listSellerProducts(supabase, seller.id, 'used');
  const hasAddress = sellerHasListingAddress(seller);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Used items</h1>
          <p className="mt-1 text-sm text-ink-mute">
            {items.length} {items.length === 1 ? 'second-hand listing' : 'second-hand listings'} ·
            sold in person, no cart
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/used" className="btn-secondary">
            View Used items
          </Link>
          {hasAddress ? (
            <Link href="/seller/dashboard/products/new?type=used" className="btn-primary">
              Sell a used item
            </Link>
          ) : (
            <Link href="/seller/dashboard/settings" className="btn-primary">
              Add pickup address
            </Link>
          )}
        </div>
      </div>

      {!hasAddress && (
        <div className="rounded-xl border border-gold-200 bg-gold-50 p-5 text-sm text-gold-800">
          <p className="font-semibold">Add your store pickup address first</p>
          <p className="mt-1 text-gold-700">
            Used items are collected in person, so a seller cannot publish one without an address
            on file. Save your city and pickup address in{' '}
            <Link href="/seller/dashboard/settings" className="font-semibold underline">
              Store Settings
            </Link>
            .
          </p>
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState
          title="No used items yet"
          description="You can sell furniture, electronics, fashion, books and more — but never food, medicine or health-care products."
          action={
            hasAddress
              ? { href: '/seller/dashboard/products/new?type=used', label: 'Sell a used item' }
              : { href: '/seller/dashboard/settings', label: 'Add pickup address' }
          }
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs uppercase tracking-wide text-ink-mute">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Item
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  City
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Price
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {items.map((product) => {
                const image = primaryImage(product.images);
                return (
                  <tr key={product.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
                          {image ? (
                            <Image src={image} alt="" fill sizes="44px" className="object-contain p-0.5" />
                          ) : (
                            <span className="text-xs text-ink-mute">—</span>
                          )}
                        </span>
                        <span className="min-w-0">
                          <Link
                            href={`/seller/dashboard/products/${product.id}/edit`}
                            className="block max-w-[220px] truncate font-medium text-ink hover:text-brand-700"
                          >
                            {product.name}
                          </Link>
                          <span className="block max-w-[220px] truncate text-xs text-ink-mute">
                            {product.condition_note ?? `/${product.slug}`}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-ink-mute">{product.local_city ?? '—'}</td>
                    <td className="px-4 py-3 text-ink-soft">{formatPrice(product.price)}</td>
                    <td className="px-4 py-3">
                      {!product.is_active ? (
                        <span className="badge bg-stone-100 text-stone-600">Inactive</span>
                      ) : (
                        <span
                          className={`badge capitalize ${
                            STATUS_STYLES[product.approval_status] ?? 'bg-stone-100 text-stone-600'
                          }`}
                        >
                          {product.approval_status}
                        </span>
                      )}
                      {product.rejection_note && (
                        <span className="mt-1 block max-w-[200px] text-xs text-red-600">
                          {product.rejection_note}
                        </span>
                      )}
                      {product.admin_note && (
                        <span className="mt-1 block max-w-[200px] text-xs text-gold-800">
                          <span className="font-semibold">Admin note:</span> {product.admin_note}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <ProductRowActions productId={product.id} isActive={product.is_active} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
