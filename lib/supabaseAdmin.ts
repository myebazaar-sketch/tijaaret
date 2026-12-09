import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { assertServiceRoleConfigured, assertSupabaseConfigured, env } from './env';

/**
 * SERVICE ROLE client — bypasses Row Level Security.
 *
 * Rules of engagement:
 *  - Server only. Never import this into a Client Component.
 *  - Only for operations a user cannot legitimately perform themselves, e.g.
 *    reading the full catalogue for the sitemap, or an admin action that has
 *    already been authorised by an explicit role check.
 */
let adminClient: SupabaseClient | null = null;

export function createSupabaseAdminClient(): SupabaseClient {
  assertSupabaseConfigured();
  assertServiceRoleConfigured();

  adminClient ??= createClient(env.supabaseUrl, env.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  return adminClient;
}
