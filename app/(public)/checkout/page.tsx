import type { Metadata } from 'next';
import { noIndexMetadata } from '@/lib/seo';
import { getCurrentProfile, getCurrentUser } from '@/lib/auth/session';
import { createSupabaseServerClient } from '@/lib/supabaseServer';
import { listBuyerAddresses } from '@/lib/queries/account';
import type { Address } from '@/lib/types';
import { CheckoutView } from '@/components/checkout/CheckoutView';

export const metadata: Metadata = noIndexMetadata(
  'Checkout',
  'Confirm your delivery address and place your order.',
  '/checkout',
);

/** Reads the session, so it must never be cached. */
export const dynamic = 'force-dynamic';

/**
 * URL: /checkout
 *
 * Order data itself lives in CartContext (client). This server shell only
 * resolves the signed-in buyer so the address form can be pre-filled (saved
 * addresses included) and the order can be linked to an account.
 */
export default async function CheckoutPage() {
  const user = await getCurrentUser();
  const profile = user ? await getCurrentProfile() : null;

  let savedAddresses: Address[] = [];
  let upiSellerIds: string[] = [];
  if (user) {
    const db = await createSupabaseServerClient();
    savedAddresses = await listBuyerAddresses(db, user.id);

    // Preloaded with the page so COD / Direct UPI choices appear instantly at
    // checkout (no client round-trip after hydration).
    const { data: upiRows, error: upiError } = await db
      .from('sellers')
      .select('id')
      .eq('accept_upi', true);

    if (upiError) {
      // Migration not applied yet, or older column privileges: COD still works.
      if (upiError.code !== '42703' && upiError.code !== '42501') {
        console.error('[checkout] UPI seller lookup failed:', upiError.message);
      }
    } else {
      upiSellerIds = ((upiRows ?? []) as { id: string }[]).map((row) => row.id);
    }
  }

  return (
    <div className="container-page py-8">
      <CheckoutView
        signedIn={Boolean(user)}
        defaultName={profile?.name ?? ''}
        defaultPhone={profile?.phone ?? ''}
        savedAddresses={savedAddresses}
        upiSellerIds={upiSellerIds}
      />
    </div>
  );
}
