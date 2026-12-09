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

type Role = 'admin' | 'seller' | 'buyer' | null;

export function UserMenu() {
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<Role>(null);
  const [ready, setReady] = useState(!isSupabaseConfigured);

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const supabase = getSupabaseBrowserClient();

    /** The role drives the extra shortcuts (admin console / seller dashboard). */
    const loadRole = async (nextUser: User | null) => {
      if (!nextUser) {
        setRole(null);
        return;
      }

      const { data } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', nextUser.id)
        .maybeSingle();

      setRole(((data as { role?: Role } | null)?.role ?? null) as Role);
    };

    supabase.auth
      .getUser()
      .then(({ data }) => {
        setUser(data.user);
        setReady(true);
        return loadRole(data.user);
      })
      .catch(() => setReady(true));

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setReady(true);
      void loadRole(session?.user ?? null);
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
    <div className="flex items-center gap-2">
      {role === 'admin' && (
        <Link href="/admin" className="btn-secondary !py-2 !text-xs sm:!text-sm">
          Admin
        </Link>
      )}
      {role === 'seller' && (
        <Link href="/seller/dashboard" className="btn-secondary !py-2 !text-xs sm:!text-sm">
          Dashboard
        </Link>
      )}
      <Link
        href="/account"
        className="btn-secondary !py-2 !text-xs sm:!text-sm"
        title={user.email ?? user.phone ?? 'Account'}
      >
        Account
      </Link>
    </div>
  );
}
