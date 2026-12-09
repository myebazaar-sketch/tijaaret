import Link from 'next/link';
import type { Metadata } from 'next';
import { getCurrentProfile, getCurrentSeller, requireUser } from '@/lib/auth/session';
import { signOut } from '@/lib/auth/actions';
import { noIndexMetadata } from '@/lib/seo';
import { initials } from '@/lib/utils';

export const metadata: Metadata = noIndexMetadata(
  'Your account',
  'Manage your account details.',
  '/account',
);

export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  const user = await requireUser('/account');
  const [profile, seller] = await Promise.all([getCurrentProfile(), getCurrentSeller()]);

  return (
    <div className="container-page max-w-2xl py-12">
      <h1 className="text-2xl font-bold tracking-tight text-ink">Your account</h1>

      <div className="mt-8 rounded-xl border border-stone-200 bg-white p-6">
        <div className="flex items-center gap-4">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-100 text-lg font-bold text-brand-800">
            {initials(profile?.name ?? user.email)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-ink">
              {profile?.name ?? 'Your name'}
            </p>
            <p className="truncate text-sm text-ink-mute">{user.email ?? user.phone}</p>
          </div>
          <span className="badge ml-auto bg-stone-100 capitalize text-stone-700">
            {profile?.role ?? 'buyer'}
          </span>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-stone-200 pt-6 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-ink-mute">Phone</dt>
            <dd className="mt-1 text-ink">{profile?.phone ?? user.phone ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-ink-mute">Email</dt>
            <dd className="mt-1 truncate text-ink">{user.email ?? '—'}</dd>
          </div>
        </dl>
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        {seller ? (
          <Link href="/seller/dashboard" className="btn-primary">
            Seller dashboard
          </Link>
        ) : (
          <Link href="/become-a-seller" className="btn-primary">
            Open a store
          </Link>
        )}

        <form action={signOut}>
          <button type="submit" className="btn-secondary">
            Sign out
          </button>
        </form>
      </div>

      <p className="mt-8 text-xs leading-relaxed text-ink-mute">
        Profile editing (name, phone, avatar upload to Supabase Storage) is part of the next
        milestone. The database policy already restricts writes to your own row.
      </p>
    </div>
  );
}
