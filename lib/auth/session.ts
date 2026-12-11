import { cache } from 'react';
import { redirect } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { isSupabaseConfigured } from '@/lib/env';
import type { Profile, Seller } from '@/lib/types';

/**
 * Request-scoped auth helpers.
 * `react/cache` dedupes the network calls when a layout + page both ask for
 * the current user.
 */

export const getCurrentUser = cache(async (): Promise<User | null> => {
  // No credentials yet (e.g. a brand-new clone): behave as "signed out"
  // instead of throwing, so protected routes redirect to /login.
  if (!isSupabaseConfigured) return null;

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const user = await getCurrentUser();
  if (!user) return null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('id, role, email, name, phone, avatar, created_at, updated_at')
    .eq('id', user.id)
    .maybeSingle();

  if (error?.code === '42703') {
    // profiles.email is added by supabase/google-auth.sql. Until it is applied,
    // keep the account screens working with the original columns.
    const fallback = await supabase
      .from('profiles')
      .select('id, role, name, phone, avatar, created_at, updated_at')
      .eq('id', user.id)
      .maybeSingle();

    const row = fallback.data as Omit<Profile, 'email'> | null;
    return row ? { ...row, email: null } : null;
  }

  return (data as Profile | null) ?? null;
});

/** The store owned by the signed-in user, if any (works for pending stores too). */
export const getCurrentSeller = cache(async (): Promise<Seller | null> => {
  const user = await getCurrentUser();
  if (!user) return null;

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('sellers')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  return (data as Seller | null) ?? null;
});

export async function isAdmin(): Promise<boolean> {
  const profile = await getCurrentProfile();
  return profile?.role === 'admin';
}

/* -------------------------------------------------------------------------- */
/*  Route guards — call these at the top of a protected Server Component      */
/* -------------------------------------------------------------------------- */

export async function requireUser(nextPath = '/') {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  return user;
}

export async function requireSeller() {
  const user = await requireUser('/seller/dashboard');
  const seller = await getCurrentSeller();

  if (!seller) {
    // Signed in, but has not opened a store yet.
    redirect('/seller/register');
  }
  return { user, seller };
}

export async function requireAdmin() {
  const user = await requireUser('/admin');
  const profile = await getCurrentProfile();

  if (profile?.role !== 'admin') {
    // Spec: a signed-in non-admin is sent back to the storefront.
    redirect('/');
  }
  return { user, profile };
}
