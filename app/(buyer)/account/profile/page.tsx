import Link from 'next/link';
import type { Metadata } from 'next';
import { getCurrentProfile, getCurrentSeller, requireUser } from '@/lib/auth/session';
import { noIndexMetadata } from '@/lib/seo';
import { ProfileForm } from '@/components/account/ProfileForm';

export const metadata: Metadata = noIndexMetadata(
  'Profile settings',
  'Update your name, mobile number and photo.',
  '/account/profile',
);

export const dynamic = 'force-dynamic';

/** Sign-in phones are E.164 (+91…); the profile form stores 10 digits. */
function tenDigitPhone(value: string | null | undefined): string {
  const digits = (value ?? '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export default async function ProfilePage() {
  const user = await requireUser('/account/profile');
  const [profile, seller] = await Promise.all([getCurrentProfile(), getCurrentSeller()]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Profile</h1>
        <p className="mt-1 text-sm text-ink-mute">
          These details are used on your orders and delivery coordination.
        </p>
      </div>

      <section className="card p-5 sm:p-6">
        <ProfileForm
          userId={user.id}
          initialName={profile?.name ?? ''}
          initialPhone={profile?.phone ?? tenDigitPhone(user.phone)}
          initialAvatar={profile?.avatar ?? ''}
        />
      </section>

      <section className="card p-5">
        <h2 className="text-sm font-bold uppercase tracking-wide text-ink-mute">Sign-in details</h2>
        <dl className="mt-3 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-ink-mute">Email</dt>
            <dd className="mt-0.5 truncate text-ink">{user.email ?? 'Not linked'}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-mute">Mobile (sign-in)</dt>
            <dd className="mt-0.5 truncate text-ink">{user.phone ?? 'Not linked'}</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs leading-relaxed text-ink-mute">
          Sign-in methods are tied to your verified email or phone. Contact support if you need to
          move your account to a different number.
        </p>
      </section>

      {seller ? (
        <section className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="text-sm font-semibold text-ink">Seller account</p>
            <p className="text-xs text-ink-mute">
              You own {seller.store_name}. Store details are managed in the seller centre.
            </p>
          </div>
          <Link href="/seller/dashboard/settings" className="btn-primary !py-2 !text-xs">
            Store settings
          </Link>
        </section>
      ) : (
        <section className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="text-sm font-semibold text-ink">Start selling</p>
            <p className="text-xs text-ink-mute">Open a store and list your products on the marketplace.</p>
          </div>
          <Link href="/become-a-seller" className="btn-primary !py-2 !text-xs">
            Open a store
          </Link>
        </section>
      )}
    </div>
  );
}
