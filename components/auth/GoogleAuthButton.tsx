'use client';

/**
 * Google sign-in button.
 *
 * Uses Supabase OAuth only — no custom OAuth flow. The short-lived cookies and
 * localStorage value carry the seller intent across the external redirect,
 * because a Server Route cannot read localStorage.
 */

import { useState } from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';

interface GoogleAuthButtonProps {
  /** Where to return after login (site-relative). */
  next?: string;
  /** Seller intent grants the seller role and opens the store form. */
  intent?: 'buyer' | 'seller';
  label?: string;
  className?: string;
}

/**
 * Canonical OAuth return URL.
 *
 * Production uses NEXT_PUBLIC_SITE_URL (https://tijaaret.com). Localhost keeps
 * the current origin so development does not bounce to production.
 */
function oauthRedirectUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL ?? '').trim().replace(/\/+$/, '');
  const { origin, hostname } = window.location;
  const isLocal =
    hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  const base = !isLocal && configured ? configured : origin;
  return `${base}/auth/callback`;
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" aria-hidden className="h-5 w-5 shrink-0">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.637-.058-1.25-.164-1.84H9v3.48h4.844a4.14 4.14 0 0 1-1.796 2.716v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.614Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.71H.957v2.332A8.997 8.997 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z"
      />
    </svg>
  );
}

export function GoogleAuthButton({
  next = '/',
  intent = 'buyer',
  label = 'Continue with Google',
  className = '',
}: GoogleAuthButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signInWithGoogle() {
    if (loading) return;
    setError(null);
    setLoading(true);

    try {
      // localStorage is the persistent intent marker; the cookie survives the
      // external OAuth round-trip so the callback route can read it.
      if (intent === 'seller') {
        window.localStorage.setItem('tijaaret_intent', 'seller');
        document.cookie = 'tijaaret_intent=seller; path=/; max-age=600; samesite=lax';
      } else {
        window.localStorage.removeItem('tijaaret_intent');
        document.cookie = 'tijaaret_intent=; path=/; max-age=0; samesite=lax';
      }

      if (next && next !== '/') {
        document.cookie = `tijaaret_next=${encodeURIComponent(next)}; path=/; max-age=600; samesite=lax`;
      } else {
        document.cookie = 'tijaaret_next=; path=/; max-age=0; samesite=lax';
      }

      const supabase = getSupabaseBrowserClient();
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          // Always return to OUR callback — never to *.supabase.co.
          redirectTo: oauthRedirectUrl(),
          queryParams: { prompt: 'select_account' },
        },
      });

      if (oauthError) {
        setError('Google login failed. Try email login.');
        setLoading(false);
      }
      // On success Supabase navigates the browser to Google.
    } catch {
      setError('Google login failed. Try email login.');
      setLoading(false);
    }
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={signInWithGoogle}
        disabled={loading}
        aria-busy={loading}
        className="flex w-full items-center justify-center gap-3 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <GoogleMark />
        {loading ? 'Connecting to Google…' : label}
      </button>

      {error && (
        <p role="alert" className="mt-2 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
