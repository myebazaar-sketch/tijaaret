import type { Metadata } from 'next';
import Link from 'next/link';
import { noIndexMetadata } from '@/lib/seo';
import { OtpLoginForm } from '@/components/auth/OtpLoginForm';
import { AuthShell } from '@/components/auth/AuthShell';
import { AuthDivider } from '@/components/auth/AuthDivider';
import { GoogleAuthButton } from '@/components/auth/GoogleAuthButton';

export const metadata: Metadata = noIndexMetadata(
  'Create account',
  'Create your marketplace account with Google or a one-time code.',
  '/signup',
);

interface PageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function SignupPage({ searchParams }: PageProps) {
  const { next } = await searchParams;
  const destination = next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
  const sellerIntent = destination === '/seller/register';

  return (
    <AuthShell
      headline="A trusted account in one step."
      blurb="Create your account with Google or a one-time code. Shop with confidence and keep every order in one place."
    >
      <h2 className="text-center text-2xl font-bold tracking-tight text-ink">
        Create your account
      </h2>
      <p className="mt-2 text-center text-sm text-ink-mute">
        Use Google in one tap, or get a one-time code on email or phone.
      </p>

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
        Already have an account?{' '}
        <Link href="/login" className="font-semibold text-brand-700 hover:underline">
          Sign in
        </Link>
      </p>

      <p className="mt-8 text-xs leading-relaxed text-ink-mute">
        By continuing you agree to our terms of use and privacy policy. We never store a
        password for you.
      </p>
    </AuthShell>
  );
}
