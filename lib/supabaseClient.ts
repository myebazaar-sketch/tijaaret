'use client';

/**
 * Browser-side Supabase client.
 *
 * Use this ONLY inside Client Components ("use client") — forms, buttons,
 * realtime listeners. Sessions are persisted in cookies so the server can read
 * them, which is what makes `middleware.ts` and Server Components auth-aware.
 *
 *   const supabase = createSupabaseBrowserClient();
 *   await supabase.auth.signInWithPassword({ email, password });
 */

import { createBrowserClient } from '@supabase/ssr';
import { assertSupabaseConfigured, env } from './env';
import { SESSION_COOKIE_OPTIONS } from './auth/session-config';

export function createSupabaseBrowserClient() {
  assertSupabaseConfigured();
  // Same 24-hour session as the server client (lib/auth/session-config.ts).
  // env.supabaseUrl is the API/Auth endpoint only. OAuth return URLs are built
  // from NEXT_PUBLIC_SITE_URL (see components/auth/GoogleAuthButton.tsx) and
  // must never point at *.supabase.co.
  return createBrowserClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
  });
}

/** Convenience singleton for components that just need to fire one query. */
let browserClient: ReturnType<typeof createSupabaseBrowserClient> | null = null;

export function getSupabaseBrowserClient() {
  browserClient ??= createSupabaseBrowserClient();
  return browserClient;
}
