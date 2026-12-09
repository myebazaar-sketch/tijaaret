import Link from 'next/link';
import type { Metadata } from 'next';
import { noIndexMetadata } from '@/lib/seo';

export const metadata: Metadata = noIndexMetadata(
  'Page not found',
  'The page you were looking for does not exist.',
  '/404',
);

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="max-w-md text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-brand-700">404</p>
        <h1 className="mt-3 text-2xl font-bold text-ink sm:text-3xl">We couldn’t find that page</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-mute">
          The link may be broken, or the product or store may have been removed.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/" className="btn-primary">
            Go home
          </Link>
          <Link href="/search" className="btn-secondary">
            Browse products
          </Link>
        </div>
      </div>
    </div>
  );
}
