import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser, getCurrentSeller } from '@/lib/auth/session';
import { noIndexMetadata } from '@/lib/seo';
import { env } from '@/lib/env';
import { StoreRegisterForm } from '@/components/seller/StoreRegisterForm';

export const metadata: Metadata = noIndexMetadata(
  'Open your store',
  'Register your store on Tijaaret and start selling.',
  '/seller/register',
);

export const dynamic = 'force-dynamic';

export default async function SellerRegisterPage() {
  // Signed-in users only; sends visitors to /login?next=/seller/register.
  const user = await requireUser('/seller/register');

  // One store per account.
  const seller = await getCurrentSeller();
  if (seller) redirect('/seller/dashboard');

  return (
    <div className="container-page max-w-3xl py-12">
      <nav aria-label="Breadcrumb" className="mb-6 text-xs text-ink-mute">
        <ol className="flex items-center gap-2">
          <li>
            <Link href="/" className="hover:text-brand-700">
              Home
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li className="font-medium text-ink">Open a store</li>
        </ol>
      </nav>

      <p className="text-sm font-semibold text-brand-700">
        {`Sell on ${env.siteName} - Jahan Niyat Saaf, Wahan Barkat`}
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-ink">Open your store</h1>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-soft">
        Tell us about your business. Every store is reviewed before it goes live — usually within
        24 hours. You can prepare products while you wait.
      </p>

      <div className="mt-8">
        <StoreRegisterForm
          userId={user.id}
          email={user.email ?? ''}
          phone={user.phone ?? ''}
        />
      </div>

      <p className="mt-10 text-xs leading-relaxed text-ink-mute">
        By submitting you confirm the details are accurate and that you are authorised to sell these
        products. GST and FSSAI details are optional and never shown publicly.
      </p>
    </div>
  );
}
