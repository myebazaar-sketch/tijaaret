import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { env, getSiteUrl, isSupabaseConfigured } from '@/lib/env';
import { SESSION_COOKIE_OPTIONS } from '@/lib/auth/session-config';

/**
 * OAuth / magic-link PKCE callback:  /auth/callback?code=...
 *
 * Supabase (Google or an email link) redirects here with a `code`, which we
 * exchange for a session cookie. The route also makes sure the `profiles` row
 * carries the Google name/avatar and the seller intent (when present).
 *
 * A Server Route cannot read localStorage, so the Google button mirrors the
 * intent and destination into short-lived cookies before leaving the site.
 */

interface ProfileRow {
  role?: string | null;
  name?: string | null;
  avatar?: string | null;
  email?: string | null;
}

type CookieToSet = { name: string; value: string; options: CookieOptions };

function safeNext(value: string | null | undefined): string {
  const next = typeof value === 'string' ? value : '';
  return next.startsWith('/') && !next.startsWith('//') ? next : '/';
}

function clearIntentCookies(response: NextResponse): NextResponse {
  response.cookies.set('tijaaret_intent', '', { path: '/', maxAge: 0 });
  response.cookies.set('tijaaret_next', '', { path: '/', maxAge: 0 });
  return response;
}

/**
 * The browser must never be left on a Supabase host. In normal traffic this is
 * the request's own origin (https://tijaaret.com); the configured site URL is
 * only the safety net.
 */
function appOrigin(request: NextRequest): string {
  const url = new URL(request.url);
  if (/(^|\.)supabase\.(co|in)$/i.test(url.hostname)) {
    return getSiteUrl();
  }
  return url.origin;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const origin = appOrigin(request);
  const code = searchParams.get('code');
  const oauthError = searchParams.get('error');

  if (!isSupabaseConfigured) {
    return clearIntentCookies(NextResponse.redirect(new URL('/login?error=google', origin)));
  }

  const intent =
    request.cookies.get('tijaaret_intent')?.value ?? searchParams.get('intent') ?? '';
  const sellerIntent = intent === 'seller';

  let requestedNext = searchParams.get('next');
  const nextCookie = request.cookies.get('tijaaret_next')?.value;
  if (!requestedNext && nextCookie) {
    try {
      requestedNext = decodeURIComponent(nextCookie);
    } catch {
      requestedNext = '/';
    }
  }
  const next = safeNext(requestedNext);

  // User closed the Google popup: stay on the login page, no scary error.
  if (!code) {
    if (oauthError === 'access_denied') {
      return clearIntentCookies(NextResponse.redirect(new URL('/login', origin)));
    }
    return clearIntentCookies(NextResponse.redirect(new URL('/login?error=google', origin)));
  }

  const supabase = (() => {
    // Route handlers need the Supabase cookie writes attached to the response
    // they return. A lightweight carrier response collects them, then they are
    // copied onto the redirect below.
    const cookieCarrier = NextResponse.json({ ok: true });

    const client = createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
      cookieOptions: SESSION_COOKIE_OPTIONS,
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          for (const { name, value, options } of cookiesToSet) {
            cookieCarrier.cookies.set(name, value, options);
          }
        },
      },
    });

    return { client, cookies: () => cookieCarrier.cookies.getAll() };
  })();

  const { data, error } = await supabase.client.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    return clearIntentCookies(NextResponse.redirect(new URL('/login?error=google', origin)));
  }

  const user = data.user;
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  const email = user.email ?? null;
  const name = String(
    metadata.full_name ||
      metadata.name ||
      metadata.preferred_username ||
      (email ? email.split('@')[0] : '') ||
      'Tijaaret member',
  ).trim();
  const avatar = String(metadata.avatar_url || metadata.picture || '').trim();

  // The signup trigger usually creates this row already; treat the callback as
  // a repair/upgrade step so Google users always have a usable profile.
  const { data: profileData } = await supabase.client
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  let profile = (profileData as ProfileRow | null) ?? null;

  if (!profile) {
    const row =
      sellerIntent
        ? { id: user.id, role: 'seller', name, phone: user.phone ?? null, avatar: avatar || null, email }
        : { id: user.id, role: 'buyer', name, phone: user.phone ?? null, avatar: avatar || null, email };

    let { error: insertError } = await supabase.client.from('profiles').insert(row);

    // Older databases may not have profiles.email yet. Keep Google login
    // working and let supabase/google-auth.sql add the column.
    if (insertError?.code === '42703' && /email/i.test(insertError.message)) {
      const withoutEmail = {
        id: row.id,
        role: row.role,
        name: row.name,
        phone: row.phone,
        avatar: row.avatar,
      };
      insertError = (await supabase.client.from('profiles').insert(withoutEmail)).error;
    }

    if (insertError?.code === '23505') {
      // The trigger won the race — read the row it created.
      const { data: retried } = await supabase.client
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();
      profile = (retried as ProfileRow | null) ?? null;
    } else if (insertError) {
      console.error('[auth.callback] profile insert failed:', insertError.message);
    } else {
      profile = { role: sellerIntent ? 'seller' : 'buyer', name, avatar, email };
    }
  } else {
    const updates: Record<string, unknown> = {};
    if (!profile.name && name) updates.name = name;
    if (!profile.avatar && avatar) updates.avatar = avatar;
    // Buyer -> seller is the one self-service role transition the database
    // guard allows; never touch an admin.
    if (sellerIntent && profile.role !== 'admin' && profile.role !== 'seller') {
      updates.role = 'seller';
    }

    if (Object.keys(updates).length > 0) {
      const { error: updateError } = await supabase.client
        .from('profiles')
        .update(updates)
        .eq('id', user.id);

      if (updateError) {
        // Name/avatar are cosmetic; the store form can still promote the role.
        console.error('[auth.callback] profile update failed:', updateError.message);
      } else {
        profile = { ...profile, ...updates } as ProfileRow;
      }
    }
  }

  const role = sellerIntent ? 'seller' : (profile?.role ?? 'buyer');

  let destination = next;
  if (sellerIntent) destination = '/seller/register';
  else if (role === 'admin') destination = '/admin';
  else if (role === 'seller') destination = '/seller/dashboard';
  else destination = next || '/';

  // Dedicated loading screen: "Logging you in... Niyat Saaf, Deal Laajawab".
  const complete = new URL('/auth/callback/complete', origin);
  complete.searchParams.set('next', destination);
  const redirect = NextResponse.redirect(complete);
  for (const cookie of supabase.cookies()) {
    redirect.cookies.set(cookie);
  }

  return clearIntentCookies(redirect);
}
