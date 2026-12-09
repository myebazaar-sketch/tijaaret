'use client';

/**
 * Small client island inside an otherwise static header.
 *
 * Reading the session here (rather than in a Server Component) keeps every
 * public page eligible for static generation / ISR.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured } from '@/lib/env';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';

export function UserMenu() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!isSupabaseConfigured);

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const supabase = getSupabaseBrowserClient();

    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
      setReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setReady(true);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Avoid a layout shift while the session resolves.
  if (!ready) {
    return <span className="h-9 w-20 animate-pulse rounded-lg bg-stone-100" aria-hidden />;
  }

  if (!user) {
    return (
      <Link href="/login" className="btn-secondary !py-2 !text-xs sm:!text-sm">
        Sign in
      </Link>
    );
  }

  return (
    <Link
      href="/account"
      className="btn-secondary !py-2 !text-xs sm:!text-sm"
      title={user.email ?? user.phone ?? 'Account'}
    >
      Account
    </Link>
  );
}
