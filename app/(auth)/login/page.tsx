import type { Metadata } from 'next';
import Link from 'next/link';
import { noIndexMetadata } from '@/lib/seo';
import { env } from '@/lib/env';
import { OtpLoginForm } from '@/components/auth/OtpLoginForm';
import { BrandLogo } from '@/components/site/BrandLogo';

export const metadata: Metadata = noIndexMetadata(
  'Sign in',
  'Sign in to your marketplace account with a one-time code.',
  '/login',
);

interface PageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

export default async function LoginPage({ searchParams }: PageProps) {
  const { next, error } = await searchParams;
  const destination = next && next.startsWith('/') && !next.startsWith('//') ? next : '/';

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel */}
      <div className="hidden flex-col justify-between bg-brand-700 p-12 text-white lg:flex">
        <Link href="/" className="text-lg font-bold">
          {env.siteName}
        </Link>
        <div>
          <h1 className="text-3xl font-bold leading-tight">
            One code. No passwords to remember.
          </h1>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-brand-100">
            Sign in with a one-time code sent to your email or phone. The same account works for
            buying and for managing your store.
          </p>
        </div>
        <p className="text-xs text-brand-200">© {new Date().getFullYear()} {env.siteName}</p>
      </div>

      {/* Form panel */}
      <div className="flex flex-col items-center justify-center px-4 py-16">
        <div className="w-full max-w-md">
          <Link
            href="/"
            className="mb-8 flex justify-center"
            aria-label={`${env.siteName} home`}
          >
            <BrandLogo className="h-16 sm:h-20" />
          </Link>

          <h2 className="text-center text-2xl font-bold tracking-tight text-ink">
            Sign in or create account
          </h2>
          <p className="mt-2 text-center text-sm text-ink-mute">
            New here? The same form creates your account automatically.
          </p>

          {error === 'not_admin' && (
            <p role="alert" className="mt-6 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              That account does not have admin access.
            </p>
          )}
          {error === 'auth' && (
            <p role="alert" className="mt-6 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              That sign-in link is invalid or has expired. Request a new code.
            </p>
          )}

          <div className="mt-8">
            <OtpLoginForm next={destination} />
          </div>

          <p className="mt-10 text-xs leading-relaxed text-ink-mute">
            By continuing you agree to our terms of use and privacy policy. We never store a
            password for you.
          </p>
        </div>
      </div>
    </div>
  );
}
