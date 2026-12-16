'use client';

/**
 * Seller-side verification of a direct UPI payment for ONE order.
 *
 * The buyer submits a UTR from their UPI app; the seller checks their own bank
 * statement and marks the payment received (or rejects it with a note). The
 * order cannot move to "Confirmed" until a UPI order is marked paid.
 */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { verifyUpiPayment } from '@/lib/actions/seller';
import { paymentStatusLabel } from '@/lib/order-flow';
import { formatPrice } from '@/lib/utils';
import type { PaymentStatus } from '@/lib/types';

interface PaymentVerificationBoxProps {
  orderId: string;
  amount: number | string;
  paymentMethod: string;
  paymentStatus: PaymentStatus;
  upiId: string | null;
  utr: string | null;
  submittedAt: string | null;
  verifiedAt: string | null;
  note: string | null;
}

function formatDateTime(value: string | null): string {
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

const STATUS_STYLES: Record<PaymentStatus, string> = {
  unpaid: 'bg-gold-50 text-gold-800',
  submitted: 'bg-gold-100 text-gold-900',
  paid: 'bg-brand-50 text-brand-800',
  rejected: 'bg-red-50 text-red-700',
};

export function PaymentVerificationBox({
  orderId,
  amount,
  paymentMethod,
  paymentStatus,
  upiId,
  utr,
  submittedAt,
  verifiedAt,
  note,
}: PaymentVerificationBoxProps) {
  const router = useRouter();
  const [noteValue, setNoteValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const numericAmount = Number(amount) || 0;

  if (paymentMethod !== 'upi') {
    return (
      <section className="card p-4 sm:p-5">
        <h2 className="text-sm font-bold text-ink">Payment</h2>
        <p className="mt-2 text-sm text-ink-soft">
          Cash on Delivery — collect <strong className="text-ink">{formatPrice(numericAmount)}</strong>{' '}
          from the buyer when handing over the order.
        </p>
      </section>
    );
  }

  function verify(decision: 'paid' | 'rejected') {
    setError(null);
    startTransition(async () => {
      try {
        const result = await verifyUpiPayment(orderId, decision, noteValue);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setNoteValue('');
        router.refresh();
      } catch {
        setError('Something went wrong while saving the payment update. Please try again.');
      }
    });
  }

  return (
    <section className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-bold text-ink">Direct UPI payment</h2>
          <span className={`badge ${STATUS_STYLES[paymentStatus] ?? 'bg-stone-100 text-stone-600'}`}>
            {paymentStatusLabel(paymentStatus)}
          </span>
        </div>
        <p className="text-base font-bold text-ink">{formatPrice(numericAmount)}</p>
      </div>

      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-ink-mute">Buyer paid to</dt>
          <dd className="break-all font-mono text-xs font-semibold text-ink">
            {upiId ?? 'UPI ID was not saved with this order'}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-mute">Buyer’s UPI reference (UTR)</dt>
          <dd className="font-mono text-xs font-semibold text-ink">
            {utr ?? 'Not submitted yet'}
          </dd>
        </div>
        {submittedAt && (
          <div>
            <dt className="text-xs text-ink-mute">Submitted</dt>
            <dd className="text-ink-soft">{formatDateTime(submittedAt)}</dd>
          </div>
        )}
        {verifiedAt && (
          <div>
            <dt className="text-xs text-ink-mute">Verified</dt>
            <dd className="text-ink-soft">{formatDateTime(verifiedAt)}</dd>
          </div>
        )}
      </dl>

      {paymentStatus === 'paid' && (
        <p className="mt-3 rounded-lg bg-brand-50 px-3 py-2 text-xs font-medium text-brand-800">
          ✓ Payment received. You can confirm and fulfil this order.
        </p>
      )}

      {paymentStatus === 'unpaid' && (
        <p className="mt-3 rounded-lg bg-stone-50 px-3 py-2 text-xs leading-relaxed text-ink-mute">
          The buyer has not submitted a UPI reference yet. If the money has already arrived in your
          bank account, you can mark it received now.
        </p>
      )}

      {paymentStatus === 'rejected' && (
        <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-700">
          Payment was rejected{note ? `: ${note}` : '.'} The buyer can submit a new UPI reference.
        </p>
      )}

      {paymentStatus !== 'paid' && (
        <>
          <label htmlFor={`payment-note-${orderId}`} className="label mt-4">
            Note <span className="font-normal text-ink-mute">(optional — shown to the buyer if rejected)</span>
          </label>
          <input
            id={`payment-note-${orderId}`}
            value={noteValue}
            onChange={(event) => setNoteValue(event.target.value)}
            className="input"
            maxLength={300}
            placeholder="e.g. UTR not found in bank statement"
            disabled={pending}
          />

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => verify('paid')}
              disabled={pending}
              className="btn-primary h-10 px-5"
            >
              {pending ? 'Saving…' : 'Mark payment received'}
            </button>
            {paymentStatus === 'submitted' && (
              <button
                type="button"
                onClick={() => verify('rejected')}
                disabled={pending}
                className="btn-secondary h-10 px-5 text-red-700"
              >
                Reject payment
              </button>
            )}
          </div>
        </>
      )}

      {error && (
        <p role="alert" className="mt-3 text-xs font-medium text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
