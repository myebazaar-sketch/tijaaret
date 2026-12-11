import type { Metadata } from 'next';
import Link from 'next/link';
import { noIndexMetadata } from '@/lib/seo';
import { OtpLoginForm } from '@/components/auth/OtpLoginForm';
import { AuthShell } from '@/components/auth/AuthShell';
import { AuthDivider } from '@/components/auth/AuthDivider';
import { GoogleAuthButton } from '@/components/auth/GoogleAuthButton';

export const metadata: Metadata = noIndexMetadata(
  'Sign in',
  'Sign in to your marketplace account with a one-time code or Google.',
  '/login',
);

interface PageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

export default async function LoginPage({ searchParams }: PageProps) {
  const { next, error } = await searchParams;
  const destination = next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
  const sellerIntent = destination === '/seller/register';

  return (
    <AuthShell
      headline="One code. No passwords to remember."
      blurb="Sign in with a one-time code or your Google account. The same account works for buying and for managing your store."
    >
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
      {error === 'google' && (
        <p role="alert" className="mt-6 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          Google login failed. Try email login.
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

      <AuthDivider />

      <GoogleAuthButton
        next={destination}
        intent={sellerIntent ? 'seller' : 'buyer'}
        label="Continue with Google"
      />

      <p className="mt-6 text-center text-sm text-ink-mute">
        New to Tijaaret?{' '}
        <Link href="/signup" className="font-semibold text-brand-700 hover:underline">
          Create an account
        </Link>
      </p>

      <p className="mt-8 text-xs leading-relaxed text-ink-mute">
        By continuing you agree to our terms of use and privacy policy. We never store a
        password for you.
      </p>
    </AuthShell>
  );
}
