'use client';

/**
 * Row actions for the seller product table.
 * Small client island so the table itself can stay a Server Component.
 */

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { deleteProduct, toggleProductActive } from '@/lib/actions/seller';

export function ProductRowActions({
  productId,
  isActive,
}: {
  productId: string;
  isActive: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleToggle() {
    startTransition(async () => {
      const result = await toggleProductActive(productId, !isActive);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  function handleDelete() {
    if (!window.confirm('Delete this product? This cannot be undone.')) return;
    startTransition(async () => {
      const result = await deleteProduct(productId);
      if (!result.ok) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Link
        href={`/seller/dashboard/products/${productId}/edit`}
        className="rounded-md px-2 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50"
      >
        Edit
      </Link>
      <button
        type="button"
        onClick={handleToggle}
        disabled={pending}
        className="rounded-md px-2 py-1 text-xs font-semibold text-ink-soft hover:bg-stone-100 disabled:opacity-50"
      >
        {isActive ? 'Deactivate' : 'Activate'}
      </button>
      <button
        type="button"
        onClick={handleDelete}
        disabled={pending}
        className="rounded-md px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
      >
        Delete
      </button>
      {error && (
        <p role="alert" className="w-full text-right text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
