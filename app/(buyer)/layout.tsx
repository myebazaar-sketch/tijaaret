import Link from 'next/link';
import type { Metadata } from 'next';
import { getCurrentProfile, requireUser } from '@/lib/auth/session';
import { signOut } from '@/lib/auth/actions';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { OPEN_ORDER_STATUSES } from '@/lib/order-flow';
import { env } from '@/lib/env';
import { noIndexMetadata } from '@/lib/seo';
import { initials, storagePublicUrl } from '@/lib/utils';
import { BuyerSidebar } from '@/components/account/BuyerSidebar';
import { BrandLogo } from '@/components/site/BrandLogo';
import { CartLink } from '@/components/cart/CartLink';

export const metadata: Metadata = noIndexMetadata(
  'My account',
  'Orders, saved addresses and profile settings.',
  '/account',
);

/** Session-dependent area: never prerender, never cache. */
export const dynamic = 'force-dynamic';

export default async function BuyerLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser('/account');
  const profile = await getCurrentProfile();

  // Count of orders that are still in motion — shown next to "My Orders".
  const supabase = await createSupabaseServerClient();
  const { count: openOrders } = await supabase
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .eq('buyer_id', user.id)
    .in('status', OPEN_ORDER_STATUSES);

  const avatar = profile?.avatar
    ? profile.avatar.startsWith('http')
      ? profile.avatar
      : storagePublicUrl('avatars', profile.avatar)
    : null;

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="border-b border-stone-200 bg-white">
        <div className="container-page flex h-16 items-center gap-4">
          <Link href="/" className="flex items-center gap-2" aria-label={`${env.siteName} home`}>
            <BrandLogo className="h-10" />
          </Link>
          <span className="hidden text-xs text-ink-mute md:inline">My account</span>

          <div className="ml-auto flex items-center gap-2">
            <Link
              href="/search"
              className="rounded-lg px-3 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-50"
            >
              Continue shopping
            </Link>
            <CartLink />
            <span className="hidden max-w-[160px] truncate text-xs text-ink-mute sm:inline">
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

      <div className="container-page grid gap-8 py-8 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-8 lg:self-start">
          <div className="card mb-4 flex items-center gap-3 p-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-100 text-sm font-bold text-brand-800">
              {avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatar} alt="" className="h-full w-full object-cover" />
              ) : (
                initials(profile?.name ?? user.email ?? user.phone)
              )}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">
                {profile?.name ?? 'Your name'}
              </p>
              <p className="truncate text-xs text-ink-mute">{user.email ?? user.phone}</p>
            </div>
          </div>

          <BuyerSidebar openOrders={openOrders ?? 0} />
        </aside>

        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
