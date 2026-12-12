'use client';

/**
 * Session-aware header menu.
 *
 * Reading the session here (rather than in a Server Component) keeps every
 * public page eligible for static generation / ISR. `onAuthStateChange` makes
 * the avatar/name update the moment Supabase signs a user in or out.
 */

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured } from '@/lib/env';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';
import { signOut } from '@/lib/auth/actions';
import { initials } from '@/lib/utils';

type Role = 'admin' | 'seller' | 'buyer' | null;

interface ProfileSummary {
  name: string | null;
  avatar: string | null;
  role: Role;
  /** True when the user owns a store (works for admins who also sell). */
  hasStore: boolean;
}

export function UserMenu() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [ready, setReady] = useState(!isSupabaseConfigured);
  const [open, setOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const supabase = getSupabaseBrowserClient();
    let active = true;

    const loadProfile = async (nextUser: User | null) => {
      if (!nextUser) {
        if (active) setProfile(null);
        return;
      }

      const [{ data }, { data: store }] = await Promise.all([
        supabase
          .from('profiles')
          .select('name, avatar, role')
          .eq('id', nextUser.id)
          .maybeSingle(),
        // Seller access comes from the store row, not the profile role, so an
        // admin can run a store too.
        supabase.from('sellers').select('id').eq('user_id', nextUser.id).maybeSingle(),
      ]);

      if (!active) return;
      const row = data as { name?: string | null; avatar?: string | null; role?: Role } | null;
      setProfile({
        name: row?.name ?? null,
        avatar: row?.avatar ?? null,
        role: row?.role ?? null,
        hasStore: Boolean(store),
      });
    };

    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!active) return;
        setUser(data.user);
        setReady(true);
        void loadProfile(data.user);
      })
      .catch(() => {
        if (active) setReady(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      setReady(true);
      setOpen(false);
      setAvatarFailed(false);
      void loadProfile(nextUser);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // Close the dropdown on outside click or Escape.
  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  // Avoid a layout shift while the session resolves.
  if (!ready) {
    return <span className="h-9 w-20 animate-pulse rounded-lg bg-stone-100" aria-hidden />;
  }

  if (!user) {
    return (
      <Link href="/login" className="btn-secondary !py-2 !text-xs sm:!text-sm">
        Login
      </Link>
    );
  }

  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  const displayName =
    profile?.name?.trim() ||
    String(metadata.full_name ?? metadata.name ?? '').trim() ||
    user.email?.split('@')[0] ||
    user.phone ||
    'Account';
  const avatarUrl =
    profile?.avatar || String(metadata.avatar_url ?? metadata.picture ?? '').trim() || '';
  const role = profile?.role ?? null;
  const hasStore = profile?.hasStore ?? false;

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        className="flex items-center gap-2 rounded-lg border border-stone-300 bg-white py-1.5 pl-1.5 pr-2 text-sm transition-colors hover:bg-stone-50"
      >
        {avatarUrl && !avatarFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatarUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setAvatarFailed(true)}
            className="h-8 w-8 rounded-full object-cover"
          />
        ) : (
          <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-800">
            {initials(displayName)}
          </span>
        )}
        <span className="hidden max-w-[120px] truncate font-semibold text-ink sm:inline">
          {displayName}
        </span>
        <svg
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden
          className={`h-3.5 w-3.5 text-ink-mute transition-transform ${open ? 'rotate-180' : ''}`}
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-xl border border-stone-200 bg-white py-1 shadow-lg"
        >
          <div className="border-b border-stone-100 px-4 py-3">
            <p className="truncate text-sm font-semibold text-ink">{displayName}</p>
            <p className="truncate text-xs text-ink-mute">{user.email ?? user.phone}</p>
            {role && (
              <span className="badge mt-1.5 bg-stone-100 capitalize text-stone-700">
                {hasStore && role !== 'seller' ? `${role} · seller` : role}
              </span>
            )}
          </div>

          <Link
            href="/orders"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="block px-4 py-2 text-sm text-ink-soft hover:bg-stone-50 hover:text-ink"
          >
            My Orders
          </Link>
          <Link
            href="/account"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="block px-4 py-2 text-sm text-ink-soft hover:bg-stone-50 hover:text-ink"
          >
            My Account
          </Link>
          <Link
            href="/account/blog"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="block px-4 py-2 text-sm text-ink-soft hover:bg-stone-50 hover:text-ink"
          >
            My Blog Posts
          </Link>
          {(hasStore || role === 'seller') && (
            <Link
              href="/seller/dashboard"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="block px-4 py-2 text-sm text-ink-soft hover:bg-stone-50 hover:text-ink"
            >
              My Store
            </Link>
          )}
          {role === 'admin' && (
            <Link
              href="/admin"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="block px-4 py-2 text-sm text-ink-soft hover:bg-stone-50 hover:text-ink"
            >
              Admin console
            </Link>
          )}

          <form action={signOut} className="border-t border-stone-100">
            <button
              type="submit"
              role="menuitem"
              className="block w-full px-4 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50"
            >
              Logout
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
