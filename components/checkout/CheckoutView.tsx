'use client';

/**
 * /checkout client view.
 *
 * Reads the cart from the SAME CartContext used by the header badge and /cart —
 * never a fresh local state. Empty cart => redirect back to /cart.
 */

import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCart } from '@/context/CartContext';
import { DeliveryOptions } from '@/components/cart/DeliveryOptions';
import { placeOrder } from '@/lib/actions/orders';
import { getSellerPaymentOptions } from '@/lib/actions/payments';
import { formatPrice } from '@/lib/utils';
import type { Address } from '@/lib/types';

interface CheckoutViewProps {
  signedIn: boolean;
  defaultName: string;
  defaultPhone: string;
  /** The buyer's address book — offered as one-click fills. */
  savedAddresses: Address[];
}

interface AddressForm {
  full_name: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function CheckoutView({
  signedIn,
  defaultName,
  defaultPhone,
  savedAddresses,
}: CheckoutViewProps) {
  const router = useRouter();
  const {
    items,
    groups,
    ready,
    subtotal,
    grandTotal,
    clearCart,
    setDeliveryMethod,
    syncing,
  } = useCart();

  const defaultSaved = savedAddresses.find((row) => row.is_default) ?? savedAddresses[0] ?? null;

  const [form, setForm] = useState<AddressForm>({
    full_name: defaultSaved?.full_name ?? defaultName,
    phone: defaultSaved?.phone ?? defaultPhone,
    line1: defaultSaved?.line1 ?? '',
    line2: defaultSaved?.line2 ?? '',
    city: defaultSaved?.city ?? '',
    state: defaultSaved?.state ?? '',
    pincode: defaultSaved?.pincode ?? '',
  });
  const [selectedAddressId, setSelectedAddressId] = useState(defaultSaved?.id ?? '');
  const [saveAddress, setSaveAddress] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [placed, setPlaced] = useState(false);

  // Which stores accept direct UPI (boolean only — the UPI ID is snapshotted
  // onto the order server-side at placement time).
  const [upiSellers, setUpiSellers] = useState<Record<string, boolean>>({});
  const [payMethods, setPayMethods] = useState<Record<string, 'cod' | 'upi'>>({});

  const sellerKey = useMemo(
    () =>
      [...new Set(groups.map((group) => group.sellerId).filter((id) => UUID.test(id)))]
        .sort()
        .join(','),
    [groups],
  );
  const sellerIds = useMemo(() => (sellerKey ? sellerKey.split(',') : []), [sellerKey]);

  useEffect(() => {
    if (!signedIn || sellerIds.length === 0) return;

    let active = true;
    getSellerPaymentOptions(sellerIds)
      .then((result) => {
        if (!active || !result.ok) return;
        setUpiSellers((current) => ({ ...current, ...result.data }));
      })
      .catch(() => {
        /* checkout still works with Cash on Delivery */
      });

    return () => {
      active = false;
    };
  }, [signedIn, sellerIds]);

  const undeliverable = groups.filter((group) => !group.deliverable);

  /* Empty cart (including a direct visit to /checkout) => back to the cart.
     Skipped once the order is placed, so it cannot race `/orders`. */
  useEffect(() => {
    if (!placed && ready && items.length === 0) router.replace('/cart');
  }, [placed, ready, items.length, router]);

  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;
    setSelectedAddressId('');
    setForm((current) => ({ ...current, [name]: value }));
  };

  const applySavedAddress = (address: Address) => {
    setSelectedAddressId(address.id);
    setForm({
      full_name: address.full_name,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2 ?? '',
      city: address.city,
      state: address.state,
      pincode: address.pincode,
    });
  };

  /** One delivery choice per seller — the server re-checks it and prices it. */
  const delivery = groups
    .filter((group) => group.sellerId)
    .map((group) => ({ seller_id: group.sellerId, method: group.method }));

  /** One payment choice per seller: COD or direct UPI (each seller paid separately). */
  const payments = groups
    .filter((group) => UUID.test(group.sellerId))
    .map((group) => ({
      seller_id: group.sellerId,
      method: (payMethods[group.sellerId] ?? 'cod') as 'cod' | 'upi',
    }));

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || items.length === 0) return;

    setError(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      const result = await placeOrder({
        items: items.map((item) => ({ product_id: item.product_id, qty: item.qty })),
        address: form,
        paymentMethod: 'cod',
        payments,
        delivery,
        saveAddress,
      });

      if (!result.ok) {
        setError(result.error);
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }

      // Order is in the database — empty the cart, then show the delivery steps.
      setPlaced(true);
      clearCart();
      router.replace(`/checkout/success?orders=${result.data.orderIds.join(',')}`);
    } catch {
      setError('Something went wrong while placing your order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!ready || (syncing && items.length > 0)) {
    return (
      <div className="mx-auto max-w-3xl">
        <div className="h-8 w-40 animate-pulse rounded bg-stone-100" aria-hidden />
        <div className="mt-6 h-64 animate-pulse rounded-xl bg-stone-100" aria-hidden />
        <p className="sr-only">Checking prices and delivery options…</p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <p className="py-16 text-center text-sm text-ink-mute">
        {placed
          ? 'Order placed — opening your orders…'
          : 'Your cart is empty — taking you back to the cart…'}
      </p>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold tracking-tight text-ink">Checkout</h1>
      <p className="mt-1 text-sm text-ink-mute">
        Review your items, confirm the delivery address and place the order.
      </p>

      {/* --------------------- One section per seller -------------------- */}
      <div className="mt-6 space-y-4">
        {groups.map((group) => (
          <section key={group.sellerId} className="card overflow-hidden">
            <h2 className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50 px-4 py-3">
              <span className="text-sm font-bold text-ink">
                Sold by <span className="text-brand-700">{group.storeName}</span>
              </span>
              <span className="text-xs font-medium text-ink-mute">
                {formatPrice(group.subtotal)} goods
              </span>
            </h2>

            <ul className="divide-y divide-stone-200">
              {group.items.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-sm font-medium text-ink">{item.name}</p>
                    <p className="mt-0.5 text-xs text-ink-mute">
                      Qty {item.qty} × {formatPrice(item.price)}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold text-ink">
                    {formatPrice(item.price * item.qty)}
                  </p>
                </li>
              ))}
            </ul>

            <div className="border-t border-stone-200 bg-stone-50/60 px-4 py-3">
              <DeliveryOptions
                options={group.options}
                method={group.method}
                onChange={(method) => setDeliveryMethod(group.sellerId, method)}
                idPrefix={`checkout-delivery-${group.sellerId}`}
              />
            </div>

            <div className="border-t border-stone-200 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                Payment · {group.storeName}
              </p>

              {upiSellers[group.sellerId] ? (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {(['cod', 'upi'] as const).map((method) => {
                    const active = (payMethods[group.sellerId] ?? 'cod') === method;
                    return (
                      <label
                        key={method}
                        className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-xs transition-colors ${
                          active
                            ? 'border-brand-500 bg-brand-50/50'
                            : 'border-stone-200 hover:bg-stone-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`payment-${group.sellerId}`}
                          value={method}
                          checked={active}
                          onChange={() =>
                            setPayMethods((current) => ({
                              ...current,
                              [group.sellerId]: method,
                            }))
                          }
                          className="mt-0.5"
                        />
                        <span>
                          <span className="block font-semibold text-ink">
                            {method === 'cod' ? 'Cash on Delivery' : 'Direct UPI'}
                          </span>
                          <span className="mt-0.5 block leading-relaxed text-ink-mute">
                            {method === 'cod'
                              ? 'Pay when the order reaches you.'
                              : `Pay ${group.storeName} directly by UPI ID / QR after placing the order.`}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-1 text-xs text-ink-mute">
                  Cash on Delivery — this store does not accept direct UPI yet.
                </p>
              )}
            </div>
          </section>
        ))}
      </div>

      {/* ----------------------------- Totals ---------------------------- */}
      <section className="card mt-4 overflow-hidden">
        <h2 className="border-b border-stone-200 bg-stone-50 px-4 py-3 text-sm font-bold uppercase tracking-wide text-ink-mute">
          Order summary
        </h2>
        <dl className="space-y-2 px-4 py-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-ink-soft">Subtotal</dt>
            <dd className="font-medium text-ink">{formatPrice(subtotal)}</dd>
          </div>

          {groups.map((group) => (
            <div key={group.sellerId} className="flex justify-between gap-3">
              <dt className="min-w-0 truncate text-ink-soft">Delivery · {group.storeName}</dt>
              <dd className="shrink-0 font-medium text-ink">
                {group.deliveryCharge === 0 ? (
                  <span className="text-brand-700">FREE</span>
                ) : (
                  formatPrice(group.deliveryCharge)
                )}
              </dd>
            </div>
          ))}

          <div className="flex justify-between border-t border-stone-200 pt-2 text-base">
            <dt className="font-semibold text-ink">Total payable</dt>
            <dd className="font-bold text-ink">{formatPrice(grandTotal)}</dd>
          </div>
        </dl>
      </section>

      {/* -------------------------- Sign-in gate ------------------------- */}
      {!signedIn ? (
        <section className="card mt-6 p-5">
          <h2 className="text-base font-bold text-ink">Sign in to place your order</h2>
          <p className="mt-1 text-sm text-ink-mute">
            Orders are linked to your account so you can track delivery and leave reviews. Your cart
            will be waiting for you.
          </p>
          <Link href="/login?next=/checkout" className="btn-primary mt-4">
            Sign in to continue
          </Link>
        </section>
      ) : (
        <>
          {savedAddresses.length > 0 && (
            <section className="card mt-6 p-5">
              <h2 className="text-base font-bold text-ink">Saved addresses</h2>
              <p className="mt-1 text-xs text-ink-mute">
                Pick a saved address to fill the form below, or edit the details.
              </p>

              <div className="mt-3 grid gap-2">
                {savedAddresses.map((address) => {
                  const selected = selectedAddressId === address.id;
                  return (
                    <label
                      key={address.id}
                      className={`flex cursor-pointer gap-3 rounded-lg border p-3 transition-colors ${
                        selected
                          ? 'border-brand-500 bg-brand-50/50'
                          : 'border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="saved_address"
                        checked={selected}
                        onChange={() => applySavedAddress(address)}
                        className="mt-1"
                      />
                      <span className="min-w-0 text-sm">
                        <span className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                          {address.label || 'Address'}
                          {address.is_default && (
                            <span className="badge bg-brand-50 text-brand-800">Default</span>
                          )}
                        </span>
                        <span className="mt-0.5 block text-xs text-ink-mute">
                          {address.full_name} · {address.phone}
                        </span>
                        <span className="mt-0.5 block text-xs text-ink-mute">
                          {[address.line1, address.line2, address.city, address.state, address.pincode]
                            .filter(Boolean)
                            .join(', ')}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>

              <Link
                href="/account/addresses"
                className="mt-3 inline-block text-xs font-semibold text-brand-700 hover:underline"
              >
                Manage saved addresses
              </Link>
            </section>
          )}

          <form onSubmit={onSubmit} className="mt-6">
          <section className="card p-5">
            <h2 className="text-base font-bold text-ink">Delivery address</h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="full_name" className="label">
                  Full name
                </label>
                <input
                  id="full_name"
                  name="full_name"
                  value={form.full_name}
                  onChange={onChange}
                  className="input"
                  autoComplete="name"
                  maxLength={80}
                  required
                />
              </div>

              <div>
                <label htmlFor="phone" className="label">
                  Mobile number
                </label>
                <input
                  id="phone"
                  name="phone"
                  value={form.phone}
                  onChange={onChange}
                  className="input"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  pattern="[6-9][0-9]{9}"
                  maxLength={10}
                  placeholder="10-digit mobile"
                  required
                />
              </div>

              <div>
                <label htmlFor="pincode" className="label">
                  PIN code
                </label>
                <input
                  id="pincode"
                  name="pincode"
                  value={form.pincode}
                  onChange={onChange}
                  className="input"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="6-digit PIN"
                  required
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="line1" className="label">
                  Address (house / street)
                </label>
                <input
                  id="line1"
                  name="line1"
                  value={form.line1}
                  onChange={onChange}
                  className="input"
                  autoComplete="address-line1"
                  maxLength={200}
                  required
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="line2" className="label">
                  Landmark / apartment (optional)
                </label>
                <input
                  id="line2"
                  name="line2"
                  value={form.line2}
                  onChange={onChange}
                  className="input"
                  autoComplete="address-line2"
                  maxLength={200}
                />
              </div>

              <div>
                <label htmlFor="city" className="label">
                  City
                </label>
                <input
                  id="city"
                  name="city"
                  value={form.city}
                  onChange={onChange}
                  className="input"
                  autoComplete="address-level2"
                  maxLength={80}
                  required
                />
                {fieldErrors['address.city'] && (
                  <p className="mt-1 text-xs text-red-600" role="alert">
                    {fieldErrors['address.city']}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="state" className="label">
                  State
                </label>
                <input
                  id="state"
                  name="state"
                  value={form.state}
                  onChange={onChange}
                  className="input"
                  autoComplete="address-level1"
                  maxLength={80}
                  required
                />
              </div>
            </div>

            <label className="mt-4 flex items-start gap-2 text-sm text-ink-soft">
              <input
                type="checkbox"
                checked={saveAddress}
                onChange={(event) => setSaveAddress(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
              />
              Save this address to my account for faster checkout next time
            </label>
          </section>

          <section className="card mt-4 p-5">
            <h2 className="text-base font-bold text-ink">Payment</h2>
            <p className="mt-2 text-xs leading-relaxed text-ink-mute">
              Choose Cash on Delivery or Direct UPI for each store in its section above. With
              Direct UPI the money goes straight to that store&apos;s own UPI account — if your
              cart has items from two stores, you will make two separate UPI payments, one per
              store order. Your order is recorded as &ldquo;pending&rdquo; until the seller
              confirms it.
            </p>
          </section>

          {error && (
            <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          {undeliverable.length > 0 && (
            <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {undeliverable.map((group) => group.storeName).join(', ')} cannot deliver these items
              right now. Go back to your cart and remove them.
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={submitting || syncing || undeliverable.length > 0}
              className="btn-primary h-11 sm:px-10"
            >
              {submitting
                ? 'Placing order…'
                : syncing
                  ? 'Checking delivery options…'
                  : `Place order · ${formatPrice(grandTotal)}`}
            </button>
            <Link href="/cart" className="text-sm font-medium text-brand-700 hover:underline">
              Back to cart
            </Link>
          </div>
        </form>
        </>
      )}
    </div>
  );
}
