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

export async function middleware(request: NextRequest) {
  // Without credentials there is nothing to refresh; let the request through so
  // the build/preview environment still renders.
  if (!isSupabaseConfigured) return NextResponse.next();

  const { pathname, search } = request.nextUrl;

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

  const needsSeller = isSellerDashboardPath(pathname);
  const needsAdmin = isAdminPath(pathname);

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
