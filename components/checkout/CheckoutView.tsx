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
import { formatPrice } from '@/lib/utils';
import type { Address } from '@/lib/types';

interface CheckoutViewProps {
  signedIn: boolean;
  defaultName: string;
  defaultPhone: string;
  /** The buyer's address book — offered as one-click fills. */
  savedAddresses: Address[];
  /** Approved stores that accept direct UPI — preloaded server-side. */
  upiSellerIds: string[];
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
  upiSellerIds,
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
    syncCart,
  } = useCart();

  // Re-price every row (including the seller's shipping slabs) on entering
  // checkout, so the summary never shows a stale shipping charge.
  useEffect(() => {
    void syncCart();
  }, [syncCart]);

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

  // Stores that accept direct UPI — known before first paint (server-preloaded).
  const upiSellerSet = useMemo(() => new Set(upiSellerIds), [upiSellerIds]);
  const [payMethods, setPayMethods] = useState<Record<string, 'cod' | 'upi'>>({});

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
  const hasUpiPayment = payments.some((choice) => choice.method === 'upi');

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

      // Order is in the database — empty the cart. Direct UPI carts go to the
      // payment page first; COD-only carts go straight to confirmation.
      setPlaced(true);
      clearCart();
      const orderIds = result.data.orderIds;
      const draftIds = result.data.draftIds;

      if (draftIds.length > 0) {
        const params = new URLSearchParams({ drafts: draftIds.join(',') });
        if (orderIds.length > 0) params.set('orders', orderIds.join(','));
        router.replace(`/checkout/pay?${params.toString()}`);
      } else {
        router.replace(`/checkout/success?orders=${orderIds.join(',')}`);
      }
    } catch {
      setError('Something went wrong while placing your order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!ready || (syncing && items.length > 0)) {
    return (
      <div className="mx-auto max-w-6xl">
        <div className="h-8 w-40 animate-pulse rounded bg-stone-100" aria-hidden />
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-6">
            <div className="h-72 animate-pulse rounded-2xl bg-stone-100" aria-hidden />
            <div className="h-96 animate-pulse rounded-2xl bg-stone-100" aria-hidden />
          </div>
          <div className="h-80 animate-pulse rounded-2xl bg-stone-100" aria-hidden />
        </div>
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

  const itemCountTotal = items.reduce((sum, item) => sum + item.qty, 0);

  return (
    <div className="mx-auto max-w-6xl">
      {/* ------------------------------ Header ------------------------------ */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-700">
            Secure checkout
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Checkout
          </h1>
          <p className="mt-1 text-sm text-ink-mute">
            Confirm your address, delivery and payment details to complete your order.
          </p>
        </div>
        <Link
          href="/cart"
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 text-xs font-semibold text-ink-soft transition-colors hover:border-brand-300 hover:text-brand-700"
        >
          <span aria-hidden>←</span> Back to cart
        </Link>
      </div>

      {/* ------------------------------ Steps ------------------------------- */}
      <ol className="mt-6 flex flex-wrap items-center gap-2 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-xs font-semibold shadow-sm sm:px-5">
        <li className="flex items-center gap-2 text-brand-700">
          <span
            className="grid h-6 w-6 place-items-center rounded-full bg-brand-600 text-[11px] text-white"
            aria-hidden
          >
            ✓
          </span>
          Cart
        </li>
        <li aria-hidden className="text-stone-300">
          —
        </li>
        <li className="flex items-center gap-2 text-ink">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-ink text-[11px] text-white">
            2
          </span>
          Checkout
        </li>
        <li aria-hidden className="text-stone-300">
          —
        </li>
        <li className="flex items-center gap-2 text-ink-mute">
          <span className="grid h-6 w-6 place-items-center rounded-full border border-stone-300 text-[11px]">
            3
          </span>
          {hasUpiPayment ? 'Payment' : 'Confirmation'}
        </li>
        <li className="ml-auto hidden items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-[11px] font-semibold text-brand-800 sm:flex">
          <span aria-hidden>🔒</span> Secure &amp; encrypted
        </li>
      </ol>

      {/* --------------------------- Sign-in gate --------------------------- */}
      {!signedIn ? (
        <section className="mt-6 overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
          <div className="grid gap-6 p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-8">
            <div>
              <span
                className="grid h-11 w-11 place-items-center rounded-full bg-brand-50 text-lg text-brand-700"
                aria-hidden
              >
                👤
              </span>
              <h2 className="mt-3 text-lg font-bold text-ink">Sign in to place your order</h2>
              <p className="mt-1 max-w-md text-sm leading-relaxed text-ink-mute">
                Orders are linked to your account so you can track delivery and leave reviews. Your
                cart will be waiting for you.
              </p>
            </div>
            <Link href="/login?next=/checkout" className="btn-primary h-11 px-6">
              Sign in to continue
            </Link>
          </div>
        </section>
      ) : (
        <form
          onSubmit={onSubmit}
          className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]"
        >
          <div className="space-y-6">
            {/* ------------------------- 1. Address ------------------------- */}
            <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-4">
                <div className="flex items-center gap-3">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">
                    1
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-ink">Delivery address</h2>
                    <p className="text-xs text-ink-mute">Where should your order be delivered?</p>
                  </div>
                </div>
                {savedAddresses.length > 0 && (
                  <Link
                    href="/account/addresses"
                    className="text-xs font-semibold text-brand-700 hover:underline"
                  >
                    Manage addresses
                  </Link>
                )}
              </header>

              <div className="p-5">
                {savedAddresses.length > 0 && (
                  <div className="mb-5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-ink-mute">
                      Saved addresses
                    </p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {savedAddresses.map((address) => {
                        const selected = selectedAddressId === address.id;
                        return (
                          <label
                            key={address.id}
                            className={`flex cursor-pointer gap-3 rounded-xl border p-3 transition-colors ${
                              selected
                                ? 'border-brand-500 bg-brand-50/60 ring-1 ring-brand-500'
                                : 'border-stone-200 hover:border-brand-300 hover:bg-stone-50'
                            }`}
                          >
                            <input
                              type="radio"
                              name="saved_address"
                              checked={selected}
                              onChange={() => applySavedAddress(address)}
                              className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
                            />
                            <span className="min-w-0 text-xs">
                              <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                                {address.label || 'Address'}
                                {address.is_default && (
                                  <span className="badge bg-brand-50 text-[10px] text-brand-800">
                                    Default
                                  </span>
                                )}
                              </span>
                              <span className="mt-0.5 block text-ink-mute">
                                {address.full_name} · {address.phone}
                              </span>
                              <span className="mt-0.5 line-clamp-2 block leading-relaxed text-ink-mute">
                                {[
                                  address.line1,
                                  address.line2,
                                  address.city,
                                  address.state,
                                  address.pincode,
                                ]
                                  .filter(Boolean)
                                  .join(', ')}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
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

                <label className="mt-5 flex items-start gap-2.5 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-3 text-sm text-ink-soft">
                  <input
                    type="checkbox"
                    checked={saveAddress}
                    onChange={(event) => setSaveAddress(event.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
                  />
                  Save this address to my account for faster checkout next time
                </label>
              </div>
            </section>

            {/* --------------------- 2. Delivery & payment ------------------ */}
            <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
              <header className="flex items-center gap-3 border-b border-stone-100 px-5 py-4">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">
                  2
                </span>
                <div>
                  <h2 className="text-sm font-bold text-ink">Delivery &amp; payment</h2>
                  <p className="text-xs text-ink-mute">
                    {groups.length} store{groups.length === 1 ? '' : 's'} in this order — each store
                    is fulfilled separately.
                  </p>
                </div>
              </header>

              <div className="divide-y divide-stone-200">
                {groups.map((group) => {
                  const groupItemCount = group.items.reduce((sum, item) => sum + item.qty, 0);
                  const payMethod = payMethods[group.sellerId] ?? 'cod';
                  const acceptsUpi = upiSellerSet.has(group.sellerId);

                  return (
                    <div key={group.sellerId} className="p-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">
                            {group.storeName.slice(0, 1).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-ink">{group.storeName}</p>
                            <p className="text-[11px] text-ink-mute">
                              {groupItemCount} item{groupItemCount === 1 ? '' : 's'} ·{' '}
                              {formatPrice(group.subtotal)}
                            </p>
                          </div>
                        </div>
                        <span className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-ink-mute">
                          Fulfilled by seller
                        </span>
                      </div>

                      <ul className="mt-4 overflow-hidden rounded-xl border border-stone-100 bg-stone-50/60">
                        {group.items.map((item) => (
                          <li key={item.id} className="flex items-center gap-3 px-3 py-2.5">
                            {item.image ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.image}
                                alt=""
                                className="h-11 w-11 shrink-0 rounded-lg border border-stone-200 bg-white object-contain p-1"
                              />
                            ) : (
                              <span
                                className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-stone-200 bg-white text-xs text-ink-mute"
                                aria-hidden
                              >
                                —
                              </span>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="line-clamp-1 text-sm font-medium text-ink">{item.name}</p>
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

                      <div className="mt-4 grid gap-4 lg:grid-cols-2">
                        <DeliveryOptions
                          options={group.options}
                          method={group.method}
                          onChange={(method) => setDeliveryMethod(group.sellerId, method)}
                          idPrefix={`checkout-delivery-${group.sellerId}`}
                        />

                        <div>
                          <p className="text-xs font-bold uppercase tracking-wide text-ink-mute">
                            Payment
                          </p>

                          {acceptsUpi ? (
                            <div className="mt-2 space-y-2">
                              {(['cod', 'upi'] as const).map((method) => {
                                const active = payMethod === method;
                                return (
                                  <label
                                    key={method}
                                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                                      active
                                        ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500'
                                        : 'border-stone-200 bg-white hover:border-brand-300'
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
                                      className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
                                    />
                                    <span className="min-w-0 flex-1">
                                      <span className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-ink">
                                        {method === 'cod' ? 'Cash on Delivery' : 'Direct UPI'}
                                        {method === 'upi' && (
                                          <span className="badge bg-brand-50 text-[10px] text-brand-800">
                                            QR / UPI ID
                                          </span>
                                        )}
                                      </span>
                                      <span className="mt-0.5 block text-xs leading-relaxed text-ink-mute">
                                        {method === 'cod'
                                          ? 'Pay the seller when your order arrives.'
                                          : `Pay ${group.storeName} by UPI. You will get a QR and the order is created after payment.`}
                                      </span>
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="mt-2 rounded-xl border border-stone-200 bg-stone-50 p-3">
                              <p className="text-sm font-semibold text-ink">Cash on Delivery</p>
                              <p className="mt-0.5 text-xs text-ink-mute">
                                This store does not accept direct UPI yet.
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </p>
            )}

            {undeliverable.length > 0 && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {undeliverable.map((group) => group.storeName).join(', ')} cannot deliver these
                items right now. Go back to your cart and remove them.
              </p>
            )}
          </div>

          {/* -------------------------- Order summary ---------------------- */}
          <aside className="lg:sticky lg:top-24">
            <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
              <header className="flex items-center justify-between gap-2 border-b border-stone-100 bg-stone-50 px-5 py-4">
                <h2 className="text-sm font-bold text-ink">Order summary</h2>
                <span className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-ink-mute">
                  {itemCountTotal} item{itemCountTotal === 1 ? '' : 's'}
                </span>
              </header>

              <div className="px-5 py-4">
                <dl className="space-y-2.5 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-mute">Subtotal</dt>
                    <dd className="font-medium text-ink">{formatPrice(subtotal)}</dd>
                  </div>

                  {groups.map((group) => (
                    <div key={group.sellerId} className="flex justify-between gap-3">
                      <dt className="min-w-0 truncate text-ink-mute">
                        Delivery · {group.storeName}
                      </dt>
                      <dd className="shrink-0 font-medium text-ink">
                        {group.deliveryCharge === 0 ? (
                          <span className="text-brand-700">FREE</span>
                        ) : (
                          formatPrice(group.deliveryCharge)
                        )}
                      </dd>
                    </div>
                  ))}

                  <div className="flex items-baseline justify-between gap-3 border-t border-stone-200 pt-3">
                    <dt className="text-base font-bold text-ink">Total payable</dt>
                    <dd className="text-xl font-extrabold tracking-tight text-ink">
                      {formatPrice(grandTotal)}
                    </dd>
                  </div>
                </dl>

                {hasUpiPayment && (
                  <p className="mt-4 rounded-xl border border-brand-100 bg-brand-50/70 px-3 py-2.5 text-[11px] leading-relaxed text-brand-800">
                    You&apos;ll pay each Direct UPI store separately on the next screen. Your order
                    is created only after payment submission.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || syncing || undeliverable.length > 0}
                  className="btn-primary mt-4 h-12 w-full text-sm"
                >
                  {submitting
                    ? hasUpiPayment
                      ? 'Opening payment…'
                      : 'Placing order…'
                    : syncing
                      ? 'Checking delivery options…'
                      : hasUpiPayment
                        ? `Continue to payment · ${formatPrice(grandTotal)}`
                        : `Place order · ${formatPrice(grandTotal)}`}
                </button>

                <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[11px] text-ink-mute">
                  <span aria-hidden>🔒</span> 100% secure checkout · Your details are safe
                </p>

                <Link
                  href="/cart"
                  className="mt-3 block text-center text-xs font-semibold text-brand-700 hover:underline"
                >
                  Back to cart
                </Link>
              </div>
            </section>

            <div className="mt-3 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-[11px] leading-relaxed text-ink-mute">
              Each store confirms and delivers its items separately. Direct UPI payments go straight
              to the seller&apos;s UPI account.
            </div>
          </aside>
        </form>
      )}
    </div>
  );
}
