'use client';

/**
 * Small action buttons on an address card: make default / remove.
 */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { deleteAddress, setDefaultAddress } from '@/lib/actions/account';

export function AddressActions({
  addressId,
  isDefault,
}: {
  addressId: string;
  isDefault: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const makeDefault = () => {
    setError(null);
    startTransition(async () => {
      const result = await setDefaultAddress(addressId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  };

  const remove = () => {
    if (!window.confirm('Remove this address from your account?')) return;
    setError(null);
    startTransition(async () => {
      const result = await deleteAddress(addressId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
      {!isDefault && (
        <button
          type="button"
          onClick={makeDefault}
          disabled={pending}
          className="text-brand-700 hover:underline disabled:opacity-60"
        >
          Set as default
        </button>
      )}
      <button
        type="button"
        onClick={remove}
        disabled={pending}
        className="text-red-600 hover:underline disabled:opacity-60"
      >
        Remove
      </button>
      {error && (
        <span role="alert" className="text-red-600">
          {error}
        </span>
      )}
    </div>
  );
}
