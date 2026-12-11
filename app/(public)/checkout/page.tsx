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
  if (user) {
    const db = await createSupabaseServerClient();
    savedAddresses = await listBuyerAddresses(db, user.id);
  }

  return (
    <div className="container-page py-8">
      <CheckoutView
        signedIn={Boolean(user)}
        defaultName={profile?.name ?? ''}
        defaultPhone={profile?.phone ?? ''}
        savedAddresses={savedAddresses}
      />
    </div>
  );
}
