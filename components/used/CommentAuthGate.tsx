'use client';

/**
 * Client-side auth gate for the used-item comment form.
 * Keeps the public product page cacheable (no cookies() read on the server).
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CommentForm } from '@/components/used/CommentForm';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';
import { isSupabaseConfigured } from '@/lib/env';

export function CommentAuthGate({
  productId,
  loginHref,
}: {
  productId: string;
  loginHref: string;
}) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setSignedIn(false);
      return;
    }

    const supabase = getSupabaseBrowserClient();
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setSignedIn(Boolean(data.session?.user));
      })
      .catch(() => {
        if (active) setSignedIn(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session?.user));
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  if (signedIn === null) {
    return <div className="mt-4 h-[132px] animate-pulse rounded-xl bg-stone-100" aria-hidden />;
  }

  if (signedIn) {
    return <CommentForm productId={productId} />;
  }

  return (
    <p className="mt-4 rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 py-5 text-center text-sm text-ink-mute">
      <Link href={loginHref} className="font-semibold text-brand-700 hover:underline">
        Log in
      </Link>{' '}
      to ask the seller a question.
    </p>
  );
}
