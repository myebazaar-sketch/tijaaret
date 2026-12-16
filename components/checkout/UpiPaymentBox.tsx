'use client';

/**
 * Direct-to-seller UPI payment card for ONE seller order.
 *
 * A multi-seller cart produces one order per seller, so the buyer may see one
 * of these cards per store — each with that store's own UPI ID, its own exact
 * amount and its own payment state.
 */

import { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import QRCode from 'qrcode';
import { submitDraftUpiPayment, submitUpiPayment } from '@/lib/actions/payments';
import { buildUpiUri, isValidUtr, normalizeUtr } from '@/lib/payments';
import { formatPrice } from '@/lib/utils';
import type { PaymentStatus } from '@/lib/types';

interface UpiPaymentBoxProps {
  orderId: string;
  amount: number | string;
  upiId: string | null;
  payeeName: string | null;
  status: PaymentStatus;
  utr: string | null;
  submittedAt?: string | null;
  verifiedAt?: string | null;
  note?: string | null;
  /** Shown so the buyer knows whose slice of a multi-store cart this is. */
  storeName?: string | null;
  /** `draft` = payment before the order exists; `order` = existing order. */
  kind?: 'order' | 'draft';
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function UpiPaymentBox({
  orderId,
  amount,
  upiId,
  payeeName,
  status,
  utr,
  submittedAt,
  verifiedAt,
  note,
  storeName,
  kind = 'order',
}: UpiPaymentBoxProps) {
  const router = useRouter();
  const [utrValue, setUtrValue] = useState('');
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const numericAmount = Number(amount) || 0;
  const payee = payeeName || storeName || 'the store';
  const reference = `${kind === 'draft' ? 'Payment' : 'Order'} #${orderId.slice(0, 8)}`;

  const uri = useMemo(() => {
    if (!upiId) return '';
    return buildUpiUri({
      upiId,
      payeeName: payee,
      amount: numericAmount,
      reference,
    });
  }, [upiId, payee, numericAmount, reference]);

  const showPaymentDetails = status === 'unpaid' || status === 'rejected';

  useEffect(() => {
    if (!uri || !showPaymentDetails) {
      setQr(null);
      return;
    }

    let cancelled = false;
    QRCode.toDataURL(uri, { width: 240, margin: 1, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (!cancelled) setQr(url);
      })
      .catch(() => {
        if (!cancelled) setQr(null);
      });

    return () => {
      cancelled = true;
    };
  }, [uri, showPaymentDetails]);

  if (!upiId) {
    return (
      <section className="rounded-2xl border border-stone-200 bg-white p-5 text-sm text-ink-mute shadow-sm">
        This store has not saved a UPI ID yet. Contact the seller or choose Cash on Delivery.
      </section>
    );
  }

  if (status === 'paid') {
    return (
      <section className="overflow-hidden rounded-2xl border border-brand-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b border-brand-100 bg-brand-50/70 px-5 py-4">
          <span
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-600 text-base font-bold text-white"
            aria-hidden
          >
            ✓
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-brand-900">Payment received</p>
            <p className="text-xs text-ink-soft">Paid directly to {payee}</p>
          </div>
          <p className="text-lg font-extrabold tracking-tight text-ink">
            {formatPrice(numericAmount)}
          </p>
        </div>
        <dl className="grid gap-3 px-5 py-4 text-xs sm:grid-cols-3">
          <div>
            <dt className="font-semibold uppercase tracking-wide text-ink-mute">UPI ID</dt>
            <dd className="mt-0.5 break-all font-mono font-semibold text-ink">{upiId}</dd>
          </div>
          {utr && (
            <div>
              <dt className="font-semibold uppercase tracking-wide text-ink-mute">Reference</dt>
              <dd className="mt-0.5 font-mono font-semibold text-ink">{utr}</dd>
            </div>
          )}
          {verifiedAt && (
            <div>
              <dt className="font-semibold uppercase tracking-wide text-ink-mute">Verified</dt>
              <dd className="mt-0.5 text-ink-soft">{formatDateTime(verifiedAt)}</dd>
            </div>
          )}
        </dl>
      </section>
    );
  }

  if (status === 'submitted') {
    return (
      <section className="overflow-hidden rounded-2xl border border-gold-300 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-3 border-b border-gold-200 bg-gold-50 px-5 py-4">
          <span
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gold-600 text-base font-bold text-white"
            aria-hidden
          >
            ⏱
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-gold-900">Payment submitted</p>
            <p className="text-xs text-ink-soft">
              Awaiting verification from {payee}
            </p>
          </div>
          <p className="text-lg font-extrabold tracking-tight text-ink">
            {formatPrice(numericAmount)}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs leading-relaxed text-ink-soft">
            Your UPI reference{' '}
            <span className="font-mono font-semibold text-ink">{utr}</span> was submitted to{' '}
            {payee}
            {submittedAt ? ` on ${formatDateTime(submittedAt)}` : ''}. The seller will verify it
            and confirm your order — no need to pay again.
          </p>
        </div>
      </section>
    );
  }

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(upiId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;

    const clean = normalizeUtr(utrValue);
    if (!isValidUtr(clean)) {
      setError('Enter the UPI reference / UTR number from your payment app (letters and numbers).');
      return;
    }

    setError(null);
    startTransition(async () => {
      try {
        const result =
          kind === 'draft'
            ? await submitDraftUpiPayment(orderId, clean)
            : await submitUpiPayment(orderId, clean);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setUtrValue('');
        router.refresh();
      } catch {
        setError('Something went wrong while submitting your reference. Please try again.');
      }
    });
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-gradient-to-r from-brand-50 via-white to-white px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-600 text-base font-bold text-white shadow-sm"
            aria-hidden
          >
            ₹
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-ink">Pay {payee}</p>
            <p className="text-xs text-ink-mute">
              {storeName ? `Store order · ${storeName}` : 'Direct UPI payment'}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-[10px] font-bold uppercase tracking-wider text-ink-mute">
            Amount payable
          </p>
          <p className="text-xl font-extrabold tracking-tight text-ink">
            {formatPrice(numericAmount)}
          </p>
        </div>
      </header>

      <div className="p-5">
        {status === 'rejected' && (
          <p
            role="alert"
            className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs leading-relaxed text-red-700"
          >
            The seller could not find this payment{note ? `: ${note}` : '.'} Check your UPI app
            and pay again, then submit the new reference number below.
          </p>
        )}

        <div className="grid gap-5 sm:grid-cols-[210px_1fr]">
          <div className="flex flex-col items-center gap-3">
            <div className="flex w-full items-center justify-between sm:w-[210px]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-ink-mute">
                Scan &amp; pay
              </span>
              <span className="rounded-full border border-brand-200 bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-800">
                Direct to seller
              </span>
            </div>
            <div className="grid h-[210px] w-[210px] place-items-center overflow-hidden rounded-2xl border border-stone-200 bg-stone-50 p-2">
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qr}
                  alt={`UPI QR code to pay ${payee}`}
                  className="h-full w-full rounded-xl bg-white"
                />
              ) : (
                <span className="px-3 text-center text-xs text-ink-mute">
                  Generating secure QR…
                </span>
              )}
            </div>
            <a
              href={uri}
              className="inline-flex h-10 w-[210px] items-center justify-center rounded-lg bg-brand-600 px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-brand-700"
            >
              Open UPI app
            </a>
            <div className="flex flex-wrap justify-center gap-1.5">
              {['GPay', 'PhonePe', 'Paytm', 'BHIM'].map((app) => (
                <span
                  key={app}
                  className="rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-[10px] font-medium text-ink-mute"
                >
                  {app}
                </span>
              ))}
            </div>
          </div>

          <div className="min-w-0 space-y-4">
            <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-brand-800">
                Step 1 · Pay the exact amount
              </p>
              <dl className="mt-3 space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-mute">Amount</dt>
                  <dd className="text-base font-extrabold text-ink">
                    {formatPrice(numericAmount)}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3 border-t border-stone-200 pt-2.5">
                  <dt className="text-ink-mute">UPI ID</dt>
                  <dd className="min-w-0 text-right">
                    <span className="block break-all font-mono text-xs font-semibold text-ink">
                      {upiId}
                    </span>
                    <button
                      type="button"
                      onClick={onCopy}
                      className="mt-1 rounded-md border border-stone-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-brand-700 hover:border-brand-300"
                    >
                      {copied ? 'Copied ✓' : 'Copy UPI ID'}
                    </button>
                  </dd>
                </div>
                <div className="flex justify-between gap-3 border-t border-stone-200 pt-2.5">
                  <dt className="text-ink-mute">Payee</dt>
                  <dd className="text-right font-medium text-ink">{payee}</dd>
                </div>
                <div className="flex justify-between gap-3 border-t border-stone-200 pt-2.5">
                  <dt className="text-ink-mute">Payment note</dt>
                  <dd className="text-right font-mono text-[11px] text-ink-soft">{reference}</dd>
                </div>
              </dl>

              <p className="mt-3 rounded-lg bg-white px-3 py-2 text-[11px] leading-relaxed text-ink-mute">
                Scan the QR or pay the UPI ID from any UPI app. The money goes straight to the
                seller’s account — Tijaaret never holds it. Different stores in one cart are paid
                separately.
              </p>
            </div>

            <form onSubmit={onSubmit} className="rounded-xl border border-stone-200 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-brand-800">
                  Step 2 · Confirm your payment
                </p>
                <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-800">
                  Required
                </span>
              </div>
              <label htmlFor={`utr-${orderId}`} className="label mt-3">
                UPI reference / UTR number
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  id={`utr-${orderId}`}
                  value={utrValue}
                  onChange={(event) => setUtrValue(event.target.value)}
                  className="input min-w-0 flex-1"
                  placeholder="e.g. 412345678901"
                  maxLength={64}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={pending}
                />
                <button
                  type="submit"
                  disabled={pending}
                  className="btn-primary h-[42px] min-w-[130px] px-4"
                >
                  {pending ? 'Submitting…' : 'I have paid'}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-ink-mute">
                Find this in your UPI app under the payment details. The seller checks it against
                their bank statement before confirming the order.
              </p>
              {error && (
                <p role="alert" className="mt-2 text-xs font-medium text-red-700">
                  {error}
                </p>
              )}
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
