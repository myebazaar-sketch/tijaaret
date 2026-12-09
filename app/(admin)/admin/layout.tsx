import Link from 'next/link';
import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/auth/session';
import { signOut } from '@/lib/auth/actions';
import { env } from '@/lib/env';
import { noIndexMetadata } from '@/lib/seo';
import { AdminSidebar } from '@/components/admin/AdminSidebar';

export const metadata: Metadata = noIndexMetadata(
  'Admin',
  'Marketplace administration.',
  '/admin',
);

/** Session-dependent area: never prerender, never cache. */
export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Server-side role check on every request. Non-admins are redirected to "/".
  const { profile } = await requireAdmin();

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="border-b border-stone-200 bg-white">
        <div className="container-page flex h-16 items-center gap-3">
          <Link href="/admin" className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-sm font-bold text-white">
              {env.siteName.charAt(0)}
            </span>
            <span className="text-sm font-bold text-ink">
              {env.siteName} <span className="text-gold-600">Admin</span>
            </span>
          </Link>

          <Link
            href="/"
            className="ml-auto hidden text-xs font-medium text-ink-mute hover:text-brand-700 sm:inline"
          >
            View storefront
          </Link>
          <span className="hidden text-xs text-ink-mute md:inline">
            {profile?.name ?? 'Administrator'}
          </span>
          <form action={signOut}>
            <button type="submit" className="btn-secondary !py-2 !text-xs">
              Sign out
            </button>
          </form>
        </div>
      </header>

      <div className="container-page grid gap-8 py-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="rounded-xl bg-brand-900 p-3 lg:sticky lg:top-8 lg:self-start">
          <p className="mb-2 hidden px-3 text-xs font-semibold uppercase tracking-wide text-brand-200 lg:block">
            Manage
          </p>
          <AdminSidebar />
        </aside>

        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
