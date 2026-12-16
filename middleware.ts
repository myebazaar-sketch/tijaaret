import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { env, isSupabaseConfigured } from '@/lib/env';
import { SESSION_COOKIE_OPTIONS } from '@/lib/auth/session-config';

/** Shape of each cookie handed to the `setAll` adapter. */
type CookieToSet = { name: string; value: string; options: CookieOptions };

/**
 * Edge middleware — the single place where the session is refreshed and
 * protected areas are gated.
 *
 * URL map (see README):
 *   /seller/[store_slug]  -> PUBLIC storefront (must stay crawlable!)
 *   /seller/dashboard     -> protected seller area
 *   /seller/products ...  -> protected seller area
 *   /admin                -> protected admin area
 *
 * Because the public storefront and the private seller area share the same
 * `/seller` prefix, protection is decided by the *second* path segment. Those
 * reserved words are also rejected as store slugs by the database constraint
 * `sellers_slug_not_reserved`.
 */

const ADMIN_SEGMENT = 'admin';

/** Segments under /seller that belong to the private dashboard. */
const RESERVED_SELLER_SEGMENTS = new Set([
  'dashboard',
  'products',
  'orders',
  'settings',
  'new',
  'store',
]);

function segments(pathname: string): string[] {
  return pathname.split('/').filter(Boolean);
}

function isAdminPath(pathname: string): boolean {
  const [first] = segments(pathname);
  return first === ADMIN_SEGMENT;
}

function isSellerDashboardPath(pathname: string): boolean {
  const [first, second] = segments(pathname);
  return first === 'seller' && second !== undefined && RESERVED_SELLER_SEGMENTS.has(second);
}

/** Cookie base name used by @supabase/ssr, e.g. `sb-<project-ref>-auth-token`. */
function authCookieBase(): string | null {
  const match = env.supabaseUrl.match(/^https?:\/\/([^.]+)\./);
  return match ? `sb-${match[1]}-auth-token` : null;
}

/** Reads the session cookie (including chunked `.0`, `.1` parts). */
function readAuthCookie(request: NextRequest): string | null {
  const base = authCookieBase();
  if (!base) return null;

  const direct = request.cookies.get(base)?.value;
  if (direct) return direct;

  let combined = '';
  for (let i = 0; i < 10; i += 1) {
    const part = request.cookies.get(`${base}.${i}`)?.value;
    if (!part) break;
    combined += part;
  }
  return combined || null;
}

/**
 * True when the session's access token is still valid for a minute. Public
 * pages do not need a user object — only enough certainty that no token
 * refresh is due — so this avoids a Supabase Auth round trip on every click.
 */
function authCookieIsFresh(raw: string): boolean {
  let value = raw;
  try {
    value = decodeURIComponent(value);
  } catch {
    /* keep raw */
  }

  if (value.startsWith('base64-')) {
    try {
      const encoded = value.slice(7).replace(/-/g, '+').replace(/_/g, '/');
      const padded = encoded.padEnd(encoded.length + ((4 - (encoded.length % 4)) % 4), '=');
      value = atob(padded);
    } catch {
      return false;
    }
  }

  try {
    const session = JSON.parse(value) as {
      expires_at?: number;
      expiresAt?: number;
    };
    const expiresAt =
      typeof session.expires_at === 'number'
        ? session.expires_at
        : typeof session.expiresAt === 'number'
          ? session.expiresAt
          : null;
    if (expiresAt === null) return false;
    return expiresAt > Math.floor(Date.now() / 1000) + 60;
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  // Without credentials there is nothing to refresh; let the request through so
  // the build/preview environment still renders.
  if (!isSupabaseConfigured) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  const needsSeller = isSellerDashboardPath(pathname);
  const needsAdmin = isAdminPath(pathname);
  const needsAuth = needsSeller || needsAdmin || pathname === '/login' || pathname === '/signup';

  /*
   * Public pages (product, category, home, cart, checkout) do not need a user
   * object. Only touch Supabase Auth when:
   *   - the route actually needs auth (dashboard/admin/login/signup), or
   *   - a session cookie exists AND is expired/about to expire.
   * Logged-out visitors and fresh sessions skip the network call entirely,
   * removing ~300–1000ms from every navigation.
   */
  if (!needsAuth) {
    const rawCookie = readAuthCookie(request);
    if (!rawCookie) return NextResponse.next();
    if (authCookieIsFresh(rawCookie)) return NextResponse.next();
  }

  // Build a response we can attach refreshed cookies to.
  let response = NextResponse.next({ request });

  const supabase = createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    // Keep the refreshed cookie's lifetime in step with the other clients.
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // IMPORTANT: getUser() (not getSession()) validates the JWT with Supabase and
  // refreshes expired tokens as a side effect of the cookie setters above.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  /** Preserve any refreshed cookies when redirecting. */
  const redirectTo = (path: string, searchString = '') => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = searchString;
    const redirectResponse = NextResponse.redirect(url);
    for (const cookie of response.cookies.getAll()) {
      redirectResponse.cookies.set(cookie);
    }
    return redirectResponse;
  };

  // ---------------- protected areas ----------------
  if (needsSeller || needsAdmin) {
    if (!user) {
      return redirectTo('/login', `?next=${encodeURIComponent(pathname + search)}`);
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    const role = (profile as { role?: string } | null)?.role;

    if (needsAdmin && role !== 'admin') {
      return redirectTo('/');
    }

    if (needsSeller && role !== 'admin' && role !== 'seller') {
      // Signed in as a buyer: send them to the "open a store" flow.
      return redirectTo('/become-a-seller');
    }
  }

  // ---------------- already signed in ----------------
  if (user && (pathname === '/login' || pathname === '/signup')) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    const role = (profile as { role?: string } | null)?.role;
    if (role === 'admin') return redirectTo('/admin');
    if (role === 'seller') return redirectTo('/seller/dashboard');
    return redirectTo('/');
  }

  return response;
}

export const config = {
  /**
   * Run on every route except static assets and image optimisation, which never
   * need authentication and would only add latency.
   */
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|css|js|txt|xml|woff|woff2)$).*)',
  ],
};
