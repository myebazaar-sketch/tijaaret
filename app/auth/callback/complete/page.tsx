import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { noIndexMetadata } from '@/lib/seo';
import { getCurrentUser } from '@/lib/auth/session';
import { env } from '@/lib/env';
import { AuthRedirect } from '@/components/auth/AuthRedirect';

export const metadata: Metadata = noIndexMetadata(
  'Logging you in',
  'Completing your sign-in.',
  '/auth/callback/complete',
);

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function AuthCompletePage({ searchParams }: PageProps) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const { next } = await searchParams;
  const destination = next && next.startsWith('/') && !next.startsWith('//') ? next : '/';

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-stone-50 px-4 text-center">
      <span className="font-brand text-3xl font-semibold tracking-tight text-brand-700">
        {env.siteName}.com
      </span>
      <p className="mt-6 text-lg font-semibold text-ink">Logging you in…</p>
      <p className="mt-1 text-sm text-ink-mute">Niyat Saaf, Deal Laajawab</p>
      <div className="mt-5 h-1.5 w-40 overflow-hidden rounded-full bg-stone-200" aria-hidden>
        <div className="h-full w-1/2 animate-pulse rounded-full bg-brand-600" />
      </div>
      <AuthRedirect next={destination} />
    </main>
  );
}
