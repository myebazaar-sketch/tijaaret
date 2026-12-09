import type { Metadata } from 'next';
import { noIndexMetadata } from '@/lib/seo';
import { CartView } from '@/components/cart/CartView';

export const metadata: Metadata = noIndexMetadata(
  'Your cart',
  'Review the items in your cart and proceed to checkout.',
  '/cart',
);

/**
 * URL: /cart
 *
 * Lives in the `(public)` route group so it inherits the site header
 * (with the live cart badge) and footer. The page itself is a thin server
 * shell — all cart state comes from CartContext on the client.
 */
export default function CartPage() {
  return (
    <div className="container-page py-8">
      <CartView />
    </div>
  );
}
