'use server';

/**
 * Local-selling reads for the product page.
 *
 * PRIVACY MODEL
 *   The page HTML (rendered for everyone, cached by ISR) only ever contains the
 *   city, the delivery mode and the radius. `local_address` and `local_phone`
 *   are delivered exclusively by these Server Actions, after the login check,
 *   so they never appear in the page source, in the RSC payload of a public
 *   render, or in the anonymous REST API (see the column grant in the SQL).
 *
 *   `show_address_publicly = false` (the default) means "city only in public".
 *   A signed-in buyer gets the full pickup point; a signed-out visitor gets the
 *   login prompt. When a seller explicitly opts in to `true`, the pickup point
 *   is released to visitors too — still through this action, never via HTML.
 */

import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { createSupabaseAdminClient } from '@/lib/supabaseAdmin';
import { getCurrentUser } from '@/lib/auth/session';
import { isSupabaseConfigured } from '@/lib/env';
import { deliveryTypeLabel, maskPhone, radiusLabel } from '@/lib/local';
import type { LocalDetailsResult, LocalViewerState } from '@/lib/types';

/** Who is viewing, so the client can gate the Buy Now button. */
export async function getLocalViewerState(): Promise<LocalViewerState> {
  if (!isSupabaseConfigured) return { authenticated: false, buyerCity: null };

  const user = await getCurrentUser();
  if (!user) return { authenticated: false, buyerCity: null };

  const db = await createSupabaseServerClient();
  const { data } = await db
    .from('orders')
    .select('address')
    .eq('buyer_id', user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const address = (data as { address?: { city?: string } } | null)?.address;
  const city = typeof address?.city === 'string' ? address.city.trim() : '';

  return { authenticated: true, buyerCity: city || null };
}

/**
 * The pickup point for one listing. Returns the address + a masked phone.
 * Called only when the shopper asks for the details.
 */
export async function getLocalPickupDetails(productId: string): Promise<LocalDetailsResult> {
  if (!isSupabaseConfigured) {
    return { ok: false, requiresLogin: false, error: 'Pickup details are unavailable right now.' };
  }

  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(productId)) {
    return { ok: false, requiresLogin: false, error: 'This listing could not be found.' };
  }

  // The user-scoped client: RLS returns public rows only. The private columns
  // (local_address / local_phone) are deliberately NOT selected here — the
  // anonymous role has no grant for them, so selecting them would make the
  // whole query fail for logged-out shoppers.
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from('products')
    .select(
      'id, selling_type, local_city, local_delivery_type, local_radius, show_address_publicly',
    )
    .eq('id', productId)
    .eq('is_approved', true)
    .eq('is_active', true)
    .maybeSingle();

  const product = data as
    | {
        id: string;
        selling_type: 'all_india' | 'local_only';
        local_city: string | null;
        local_delivery_type: string | null;
        local_radius: string | null;
        show_address_publicly: boolean;
      }
    | null;

  if (error || !product || product.selling_type === 'all_india') {
    return { ok: false, requiresLogin: false, error: 'Pickup details are not available for this listing.' };
  }

  const user = await getCurrentUser();
  if (!user && !product.show_address_publicly) {
    return { ok: false, requiresLogin: true, error: 'Login to see pickup address' };
  }

  // The authorisation decision is made above. The private columns then come
  // from the service-role client because the anonymous role cannot read them
  // even when the seller opted into public pickup details.
  let privateDb = db;
  try {
    privateDb = createSupabaseAdminClient();
  } catch {
    // No service-role key (e.g. preview): a signed-in user can still read the
    // columns through their own session.
  }

  const { data: privateRow, error: privateError } = await privateDb
    .from('products')
    .select('local_address, local_phone')
    .eq('id', productId)
    .eq('is_approved', true)
    .eq('is_active', true)
    .maybeSingle();

  const pickup = privateRow as { local_address: string | null; local_phone: string | null } | null;

  if (privateError || !pickup) {
    return { ok: false, requiresLogin: false, error: 'Pickup details are not available for this listing.' };
  }

  if (!pickup.local_address) {
    return { ok: false, requiresLogin: false, error: 'The seller has not shared a pickup address yet.' };
  }

  return {
    ok: true,
    data: {
      localCity: product.local_city ?? '',
      localAddress: pickup.local_address,
      localPhoneMasked: maskPhone(pickup.local_phone),
      deliveryLabel: deliveryTypeLabel(product.local_delivery_type),
      radiusLabel: radiusLabel(product.local_radius),
    },
  };
}
