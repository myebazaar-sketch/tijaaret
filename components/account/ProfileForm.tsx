'use client';

/**
 * Buyer profile editor: display name, mobile number and avatar.
 *
 * The image is uploaded to Supabase Storage first (the bucket policy only
 * allows writes inside the user's own folder), then the public URL is saved
 * through the server action.
 */

import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { updateProfile } from '@/lib/actions/account';
import { BUCKETS, uploadImage, validateImageFile } from '@/lib/storage';
import { initials } from '@/lib/utils';

interface ProfileFormProps {
  userId: string;
  initialName: string;
  initialPhone: string;
  initialAvatar: string;
}

export function ProfileForm({
  userId,
  initialName,
  initialPhone,
  initialAvatar,
}: ProfileFormProps) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone);
  const [avatar, setAvatar] = useState(initialAvatar);
  const [preview, setPreview] = useState(initialAvatar);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setError(null);
    setSuccess(null);
    if (!file) return;

    const invalid = validateImageFile(file);
    if (invalid) {
      setError(invalid);
      event.target.value = '';
      return;
    }

    setPreview(URL.createObjectURL(file));
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    setError(null);
    setFieldErrors({});
    setSuccess(null);
    setSubmitting(true);

    try {
      let avatarUrl = avatar;
      const file = fileRef.current?.files?.[0];

      if (file) {
        avatarUrl = await uploadImage(BUCKETS.avatars, file, userId);
      }

      const result = await updateProfile({ name, phone, avatar: avatarUrl });

      if (!result.ok) {
        setError(result.error);
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }

      setAvatar(avatarUrl);
      setPreview(avatarUrl);
      if (fileRef.current) fileRef.current.value = '';
      setSuccess('Profile updated.');
      router.refresh();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Could not save your profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <span className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-100 text-xl font-bold text-brand-800">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="h-full w-full object-cover" />
          ) : (
            initials(name)
          )}
        </span>
        <div>
          <label htmlFor="avatar" className="btn-secondary cursor-pointer !py-2 !text-xs">
            Change photo
          </label>
          <input
            id="avatar"
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={onFileChange}
            className="sr-only"
          />
          <p className="mt-1.5 text-xs text-ink-mute">JPG, PNG or WebP up to 5 MB.</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="name" className="label">
            Full name
          </label>
          <input
            id="name"
            name="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="input"
            autoComplete="name"
            maxLength={80}
            required
          />
          {fieldErrors.name && (
            <p className="mt-1 text-xs text-red-600" role="alert">
              {fieldErrors.name}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="phone" className="label">
            Mobile number
          </label>
          <input
            id="phone"
            name="phone"
            value={phone}
            onChange={(event) => setPhone(event.target.value.replace(/\D/g, '').slice(0, 10))}
            className="input"
            inputMode="numeric"
            autoComplete="tel-national"
            pattern="[6-9][0-9]{9}"
            maxLength={10}
            placeholder="10-digit mobile"
          />
          {fieldErrors.phone && (
            <p className="mt-1 text-xs text-red-600" role="alert">
              {fieldErrors.phone}
            </p>
          )}
          <p className="mt-1 text-xs text-ink-mute">Used to coordinate delivery on your orders.</p>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">
          {success}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button type="submit" disabled={submitting} className="btn-primary">
          {submitting ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </form>
  );
}
