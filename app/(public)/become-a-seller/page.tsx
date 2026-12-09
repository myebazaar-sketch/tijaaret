import type { Metadata } from 'next';
import Link from 'next/link';
import { buildMetadata } from '@/lib/seo';
import { env } from '@/lib/env';

export const metadata: Metadata = buildMetadata({
  title: 'Sell on Tijaaret',
  description:
    'Open your store, list your products and reach buyers across India. Every store is reviewed before going live.',
  path: '/become-a-seller',
});

const steps = [
  {
    title: '1. Create your account',
    body: 'Sign in with a one-time code on your email or phone. No password to remember.',
  },
  {
    title: '2. Open your store',
    body: 'Pick a store name and a permanent URL like /seller/your-store. Add your city and a description.',
  },
  {
    title: '3. Get verified',
    body: 'Every new store is reviewed before it goes live — usually within 24 hours.',
  },
  {
    title: '4. List products',
    body: 'Add products with photos, price, MRP and stock. Each product gets its own SEO-friendly URL.',
  },
];

export default function BecomeASellerPage() {
  return (
    <div className="container-page py-16">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-700">
          {`${env.siteName} - ${env.siteTagline}`}
        </p>
        <h1 className="mt-3 text-3xl font-bold leading-tight tracking-tight text-ink sm:text-4xl">
          Sell your products to buyers who value trust.
        </h1>
        <p className="mt-4 text-base leading-relaxed text-ink-soft">
          Independent stores, one marketplace. You keep control of your listings, prices and stock;
          we handle discovery, search and the storefront.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/seller/register" className="btn-primary">
            Open your store
          </Link>
          <Link href="/search" className="btn-secondary">
            See what’s listed
          </Link>
        </div>
      </div>

      <ol className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step) => (
          <li key={step.title} className="card p-5">
            <p className="text-sm font-semibold text-ink">{step.title}</p>
            <p className="mt-2 text-sm leading-relaxed text-ink-mute">{step.body}</p>
          </li>
        ))}
      </ol>

      <div className="mt-12 grid gap-6 rounded-xl bg-stone-50 p-6 sm:grid-cols-3">
        <div>
          <p className="text-sm font-semibold text-ink">No listing fee</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-mute">
            Publish your catalogue for free. Commission applies only to completed sales.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold text-ink">Your own storefront</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-mute">
            A dedicated, indexable page at {env.siteName.toLowerCase()}.com/seller/your-store.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold text-ink">Verified buyers</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-mute">
            Every order comes from a validated account. No fake enquiries.
          </p>
        </div>
      </div>
    </div>
  );
}
