/**
 * Login session lifetime — one place, used by every Supabase client.
 *
 * How the pieces fit together:
 *   - The Supabase access token (JWT) lasts one hour. `middleware.ts` refreshes
 *     it silently on every request, so the user never notices.
 *   - The *session cookie* (`sb-…-auth-token`) is what survives a browser
 *     restart. Without a value here @supabase/ssr sets it to 400 days, so a
 *     login parked in a shared phone would stay valid for over a year.
 *   - Because @supabase/ssr re-issues the cookie whenever it refreshes the
 *     token (about once an hour), this maxAge behaves as "24 hours after the
 *     last activity": an active user keeps sliding forward, an idle one is
 *     signed out after a day.
 *
 * Absolute cap: for "sign out exactly 24 h after login" turn on
 * Authentication -> Sessions -> Time-box user sessions = 86400 in Supabase.
 *
 * Override with NEXT_PUBLIC_SESSION_MAX_AGE_SECONDS (seconds) if you ever want
 * 7 days, etc. The `NEXT_PUBLIC_` prefix is required so the browser client sees
 * the same value.
 */

const DEFAULT_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24; // 24 hours

function resolveMaxAge(): number {
  const configured = Number(process.env.NEXT_PUBLIC_SESSION_MAX_AGE_SECONDS);

  if (Number.isFinite(configured) && configured >= 60) {
    return Math.floor(configured);
  }
  return DEFAULT_SESSION_MAX_AGE_SECONDS;
}

/** Seconds the session cookie may live without being refreshed. */
export const SESSION_MAX_AGE_SECONDS = resolveMaxAge();

/**
 * Cookie options shared by the browser client, the server client and the
 * middleware — they MUST agree, otherwise the two clients keep fighting over
 * two differently-scoped cookies and the user appears logged out at random.
 *
 * `httpOnly: false` is deliberate: the browser client reads the cookie.
 * Security comes from the httpOnly-free session being a token pair, not from
 * an opaque cookie id.
 */
export const SESSION_COOKIE_OPTIONS = {
  path: '/',
  sameSite: 'lax' as const,
  httpOnly: false,
  maxAge: SESSION_MAX_AGE_SECONDS,
} as const;
