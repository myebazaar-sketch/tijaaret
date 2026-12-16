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
import { submitUpiPayment } from '@/lib/actions/payments';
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
}: UpiPaymentBoxProps) {
  const router = useRouter();
  const [utrValue, setUtrValue] = useState('');
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const numericAmount = Number(amount) || 0;
  const payee = payeeName || storeName || 'the store';
  const reference = `Order #${orderId.slice(0, 8)}`;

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
      <section className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm text-ink-mute">
        This store has not saved a UPI ID yet. Contact the seller or choose Cash on Delivery.
      </section>
    );
  }

  if (status === 'paid') {
    return (
      <section className="rounded-xl border border-brand-200 bg-brand-50/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold text-brand-800">✓ Payment received</p>
          <p className="text-base font-bold text-ink">{formatPrice(numericAmount)}</p>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-ink-soft">
          Paid via UPI to {payee} ({upiId})
          {utr ? ` · Reference ${utr}` : ''}
          {verifiedAt ? ` · Verified ${formatDateTime(verifiedAt)}` : ''}
        </p>
      </section>
    );
  }

  if (status === 'submitted') {
    return (
      <section className="rounded-xl border border-gold-300 bg-gold-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold text-gold-800">Verification pending</p>
          <p className="text-base font-bold text-ink">{formatPrice(numericAmount)}</p>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-ink-soft">
          Your UPI reference <span className="font-mono font-semibold text-ink">{utr}</span> was
          submitted to {payee}
          {submittedAt ? ` on ${formatDateTime(submittedAt)}` : ''}. The seller will verify it and
          confirm the order — no need to pay again.
        </p>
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
        const result = await submitUpiPayment(orderId, clean);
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
    <section className="rounded-xl border border-stone-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-ink">Pay {payee} by UPI</p>
          {storeName && (
            <p className="text-xs text-ink-mute">
              This payment is only for {storeName}&apos;s items in your cart.
            </p>
          )}
        </div>
        <p className="text-lg font-bold text-ink">{formatPrice(numericAmount)}</p>
      </div>

      {status === 'rejected' && (
        <p
          role="alert"
          className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-700"
        >
          The seller could not find this payment
          {note ? `: ${note}` : '.'} Check your UPI app and pay again, then submit the new
          reference number below.
        </p>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-[auto_1fr]">
        <div className="flex flex-col items-center gap-2">
          <div className="grid h-[200px] w-[200px] place-items-center overflow-hidden rounded-xl border border-stone-200 bg-stone-50">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qr} alt={`UPI QR code to pay ${payee}`} className="h-full w-full" />
            ) : (
              <span className="px-3 text-center text-xs text-ink-mute">
                Generating QR code…
              </span>
            )}
          </div>
          <a href={uri} className="btn-secondary h-9 px-4 text-xs">
            Open UPI app
          </a>
        </div>

        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
            Step 1 — pay the exact amount
          </p>
          <dl className="mt-2 space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-ink-mute">Amount</dt>
              <dd className="font-bold text-ink">{formatPrice(numericAmount)}</dd>
            </div>
            <div className="flex items-start justify-between gap-3">
              <dt className="text-ink-mute">UPI ID</dt>
              <dd className="min-w-0 text-right">
                <span className="break-all font-mono text-xs font-semibold text-ink">{upiId}</span>
                <button
                  type="button"
                  onClick={onCopy}
                  className="ml-2 text-xs font-semibold text-brand-700 hover:underline"
                >
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink-mute">Payee</dt>
              <dd className="text-right font-medium text-ink">{payee}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink-mute">Note</dt>
              <dd className="text-right font-mono text-xs text-ink-soft">{reference}</dd>
            </div>
          </dl>

          <p className="mt-3 rounded-lg bg-stone-50 px-3 py-2 text-[11px] leading-relaxed text-ink-mute">
            Scan the QR or pay to the UPI ID from any UPI app. This money goes directly to the
            seller — not to Tijaaret. If your cart has items from more than one store, each store
            gets its own UPI payment.
          </p>

          <form onSubmit={onSubmit} className="mt-4 border-t border-stone-200 pt-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
              Step 2 — submit your reference
            </p>
            <label htmlFor={`utr-${orderId}`} className="label mt-2">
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
              <button type="submit" disabled={pending} className="btn-primary h-[42px] px-4">
                {pending ? 'Submitting…' : 'I have paid'}
              </button>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-ink-mute">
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
    </section>
  );
}
