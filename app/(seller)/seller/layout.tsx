import Link from 'next/link';
import type { Metadata } from 'next';
import { requireSeller } from '@/lib/auth/session';
import { signOut } from '@/lib/auth/actions';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { OPEN_ORDER_STATUSES } from '@/lib/order-flow';
import { env } from '@/lib/env';
import { noIndexMetadata } from '@/lib/seo';
import { SellerSidebar } from '@/components/seller/SellerSidebar';

export const metadata: Metadata = noIndexMetadata(
  'Seller dashboard',
  'Manage your store, products and orders.',
  '/seller/dashboard',
);

/** Session-dependent area: never prerender, never cache. */
export const dynamic = 'force-dynamic';

export default async function SellerLayout({ children }: { children: React.ReactNode }) {
  // Redirects to /login (or /seller/register) when the visitor has no store.
  const { seller, user } = await requireSeller();

  // Count of orders that still need the seller — shown next to "Orders".
  const supabase = await createSupabaseServerClient();
  const { count: openOrders } = await supabase
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .eq('seller_id', seller.id)
    .in('status', OPEN_ORDER_STATUSES);

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="border-b border-stone-200 bg-white">
        <div className="container-page flex h-16 items-center gap-4">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-sm font-bold text-white">
              {env.siteName.charAt(0)}
            </span>
            <span className="hidden text-sm font-bold text-ink sm:inline">{env.siteName}</span>
          </Link>
          <span className="hidden text-xs text-ink-mute md:inline">Seller centre</span>

          <div className="ml-auto flex items-center gap-2">
            <Link
              href={`/seller/${seller.store_slug}`}
              className="rounded-lg px-3 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-50"
            >
              View store
            </Link>
            <span className="hidden text-xs text-ink-mute sm:inline">
              {user.email ?? user.phone}
            </span>
            <form action={signOut}>
              <button type="submit" className="btn-secondary !py-2 !text-xs">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      {!seller.is_approved && (
        <div className="border-b border-gold-200 bg-gold-50">
          <div className="container-page py-3 text-sm text-gold-900">
            <strong>Your store is under review. Approval within 24 hours.</strong> You can prepare
            listings now — they go live once approved.
          </div>
        </div>
      )}

      <div className="container-page grid gap-8 py-8 lg:grid-cols-[210px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-8 lg:self-start">
          <p className="mb-2 hidden px-3 text-xs font-semibold uppercase tracking-wide text-ink-mute lg:block">
            {seller.store_name}
          </p>
          <SellerSidebar openOrders={openOrders ?? 0} />
        </aside>

        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
