'use client';

/**
 * Admin review panel: approve / reject a listing and leave a private note.
 *
 * The note is independent of the decision — it is the "audit suggestion" that
 * the seller sees on the listing and in their product editor. Rejecting still
 * requires a reason (that is what the seller is told to fix).
 */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setProductAdminNote, setProductApproval } from '@/lib/actions/admin';

export function ProductReviewActions({
  productId,
  productName,
  status,
  adminNote,
  rejectionNote,
}: {
  productId: string;
  productName: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string | null;
  rejectionNote: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [note, setNote] = useState(adminNote ?? '');
  const [noteSaved, setNoteSaved] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  function saveNote() {
    setError(null);
    setNoteSaved(false);
    startTransition(async () => {
      const result = await setProductAdminNote(productId, note);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setNoteSaved(true);
      router.refresh();
    });
  }

  /** Saves the note first when the admin typed one and jumped straight to a decision. */
  async function persistNote(): Promise<boolean> {
    if (note.trim() === (adminNote ?? '').trim()) return true;

    const saved = await setProductAdminNote(productId, note);
    if (!saved.ok) {
      setError(saved.error);
      return false;
    }
    setNoteSaved(true);
    return true;
  }

  function approve() {
    setError(null);
    startTransition(async () => {
      if (!(await persistNote())) return;
      const result = await setProductApproval(productId, 'approved');
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  function reject() {
    if (!reason.trim()) {
      setError('Add a reason so the seller knows what to fix.');
      return;
    }
    setError(null);
    startTransition(async () => {
      if (!(await persistNote())) return;
      const result = await setProductApproval(productId, 'rejected', reason);
      if (!result.ok) setError(result.error);
      else {
        setRejecting(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="admin-note" className="label">
          Note to the seller (optional)
        </label>
        <textarea
          id="admin-note"
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
            setNoteSaved(false);
          }}
          rows={4}
          maxLength={500}
          className="input resize-y !text-sm"
          placeholder="e.g. Add the net weight and a photo of the label. Everything else looks good."
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-xs text-ink-mute">{note.length}/500</span>
          <button
            type="button"
            onClick={saveNote}
            disabled={pending || note === (adminNote ?? '')}
            className="rounded-md border border-stone-300 px-3 py-1.5 text-xs font-semibold text-ink-soft hover:bg-stone-50 disabled:opacity-50"
          >
            {noteSaved ? 'Note saved ✓' : 'Save note'}
          </button>
        </div>
        <p className="mt-1 text-xs text-ink-mute">
          Kept private: only you and the seller can read it. It does not change the status.
        </p>
      </div>

      {status === 'rejected' && rejectionNote && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          <span className="font-semibold">Rejection sent:</span> {rejectionNote}
        </p>
      )}

      <div className="border-t border-stone-200 pt-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
          “{productName}”
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={approve}
            disabled={pending || status === 'approved'}
            className="btn-primary !py-2 !text-xs"
          >
            {status === 'approved' ? 'Approved' : 'Approve & publish'}
          </button>
          <button
            type="button"
            onClick={() => setRejecting((value) => !value)}
            disabled={pending}
            className="btn-secondary !py-2 !text-xs"
          >
            {status === 'rejected' ? 'Reject again' : 'Reject'}
          </button>
        </div>
      </div>

      {rejecting && (
        <div className="rounded-lg border border-stone-200 bg-stone-50 p-2">
          <label htmlFor="reject-reason" className="mb-1 block text-xs text-ink-mute">
            Why is this listing being rejected?
          </label>
          <textarea
            id="reject-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={2}
            maxLength={300}
            className="input !py-1.5 !text-xs"
            placeholder="e.g. Images do not match the product description"
          />
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejecting(false)}
              className="rounded-md px-2 py-1 text-xs text-ink-mute"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={reject}
              disabled={pending}
              className="rounded-md bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              Confirm reject
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
