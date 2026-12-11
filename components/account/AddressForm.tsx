'use client';

/**
 * Create / edit a delivery address. Rendered inline on the addresses page.
 */

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { saveAddress } from '@/lib/actions/account';
import type { Address } from '@/lib/types';

interface AddressFormProps {
  address?: Address;
}

export function AddressForm({ address }: AddressFormProps) {
  const router = useRouter();
  const editing = Boolean(address);

  const [label, setLabel] = useState(address?.label ?? 'Home');
  const [fullName, setFullName] = useState(address?.full_name ?? '');
  const [phone, setPhone] = useState(address?.phone ?? '');
  const [line1, setLine1] = useState(address?.line1 ?? '');
  const [line2, setLine2] = useState(address?.line2 ?? '');
  const [city, setCity] = useState(address?.city ?? '');
  const [state, setState] = useState(address?.state ?? '');
  const [pincode, setPincode] = useState(address?.pincode ?? '');
  const [isDefault, setIsDefault] = useState(address?.is_default ?? false);

  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    setError(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      const result = await saveAddress({
        id: address?.id,
        label,
        fullName,
        phone,
        line1,
        line2,
        city,
        state,
        pincode,
        isDefault,
      });

      if (!result.ok) {
        setError(result.error);
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }

      router.push('/account/addresses');
      router.refresh();
    } catch {
      setError('Something went wrong while saving this address. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-ink">
          {editing ? 'Edit address' : 'Add a new address'}
        </h2>
        <Link href="/account/addresses" className="text-xs font-semibold text-ink-mute hover:text-ink">
          Cancel
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="label" className="label">
            Save as
          </label>
          <input
            id="label"
            name="label"
            list="address-labels"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            className="input"
            maxLength={30}
            placeholder="Home, Work, Other…"
          />
          <datalist id="address-labels">
            <option value="Home" />
            <option value="Work" />
            <option value="Other" />
          </datalist>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="full_name" className="label">
            Full name
          </label>
          <input
            id="full_name"
            name="full_name"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            className="input"
            autoComplete="name"
            maxLength={80}
            required
          />
          {fieldErrors.fullName && (
            <p className="mt-1 text-xs text-red-600" role="alert">
              {fieldErrors.fullName}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="address_phone" className="label">
            Mobile number
          </label>
          <input
            id="address_phone"
            name="phone"
            value={phone}
            onChange={(event) => setPhone(event.target.value.replace(/\D/g, '').slice(0, 10))}
            className="input"
            inputMode="numeric"
            autoComplete="tel-national"
            pattern="[6-9][0-9]{9}"
            maxLength={10}
            placeholder="10-digit mobile"
            required
          />
          {fieldErrors.phone && (
            <p className="mt-1 text-xs text-red-600" role="alert">
              {fieldErrors.phone}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="pincode" className="label">
            PIN code
          </label>
          <input
            id="pincode"
            name="pincode"
            value={pincode}
            onChange={(event) => setPincode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            className="input"
            inputMode="numeric"
            autoComplete="postal-code"
            pattern="[0-9]{6}"
            maxLength={6}
            placeholder="6-digit PIN"
            required
          />
          {fieldErrors.pincode && (
            <p className="mt-1 text-xs text-red-600" role="alert">
              {fieldErrors.pincode}
            </p>
          )}
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="line1" className="label">
            Address (house / street)
          </label>
          <input
            id="line1"
            name="line1"
            value={line1}
            onChange={(event) => setLine1(event.target.value)}
            className="input"
            autoComplete="address-line1"
            maxLength={200}
            required
          />
          {fieldErrors.line1 && (
            <p className="mt-1 text-xs text-red-600" role="alert">
              {fieldErrors.line1}
            </p>
          )}
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="line2" className="label">
            Landmark / apartment (optional)
          </label>
          <input
            id="line2"
            name="line2"
            value={line2}
            onChange={(event) => setLine2(event.target.value)}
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
            value={city}
            onChange={(event) => setCity(event.target.value)}
            className="input"
            autoComplete="address-level2"
            maxLength={80}
            required
          />
          {fieldErrors.city && (
            <p className="mt-1 text-xs text-red-600" role="alert">
              {fieldErrors.city}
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
            value={state}
            onChange={(event) => setState(event.target.value)}
            className="input"
            autoComplete="address-level1"
            maxLength={80}
            required
          />
          {fieldErrors.state && (
            <p className="mt-1 text-xs text-red-600" role="alert">
              {fieldErrors.state}
            </p>
          )}
        </div>
      </div>

      <label className="flex items-start gap-2 text-sm text-ink-soft">
        <input
          type="checkbox"
          checked={isDefault}
          onChange={(event) => setIsDefault(event.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-stone-300 text-brand-600 focus:ring-brand-500"
        />
        Use this as my default delivery address
      </label>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button type="submit" disabled={submitting} className="btn-primary">
          {submitting ? 'Saving…' : editing ? 'Save address' : 'Add address'}
        </button>
        <Link href="/account/addresses" className="btn-secondary">
          Cancel
        </Link>
      </div>
    </form>
  );
}
