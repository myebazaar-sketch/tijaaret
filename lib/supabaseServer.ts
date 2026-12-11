import { cookies } from 'next/headers';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { assertSupabaseConfigured, env, isSupabaseConfigured } from './env';
import { SESSION_COOKIE_OPTIONS } from './auth/session-config';

/** Shorthand for the client type used across query modules. */
export type DbClient = SupabaseClient;

/** Shape of each cookie handed to the `setAll` adapter. */
type CookieToSet = { name: string; value: string; options: CookieOptions };

/**
 * Auth-aware server client (reads/writes the session cookies).
 *
 * Use in: Server Components, Server Actions, Route Handlers and middleware.
 * RLS is applied with the *signed-in user's* JWT — never use this to bypass RLS.
 *
 * `cookies()` is async in Next.js 15, so every call site must `await` this.
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient> {
  assertSupabaseConfigured();
  const cookieStore = await cookies();

  return createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    // 24-hour login session (lib/auth/session-config.ts) — must match the
    // browser client and middleware cookie options exactly.
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot mutate cookies. That is fine: the session
          // is refreshed in middleware.ts instead, so nothing is lost here.
        }
      },
    },
  });
}

/**
 * Cookie-free anonymous client.
 *
 * Because it never touches `cookies()`, public pages built on top of it can be
 * statically rendered / ISR cached — which is exactly what we want for SEO.
 */
let publicClient: SupabaseClient | null = null;

export function createSupabasePublicClient(): SupabaseClient {
  assertSupabaseConfigured();
  publicClient ??= createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return publicClient;
}

/**
 * Same as above but returns `null` instead of throwing when credentials are
 * absent. Query modules use this so `next build` succeeds even before the
 * environment is wired up — pages simply render empty states.
 */
export function getPublicClientOrNull(): SupabaseClient | null {
  if (!isSupabaseConfigured) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[supabase] Missing NEXT_PUBLIC_SUPABASE_URL / _ANON_KEY — returning empty data.');
    }
    return null;
  }
  return createSupabasePublicClient();
}
