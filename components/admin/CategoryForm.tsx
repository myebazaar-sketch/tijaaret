'use client';

/** Add a marketplace category. */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createCategory } from '@/lib/actions/admin';

export function CategoryForm() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await createCategory({ name, description });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setName('');
      setDescription('');
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="category-name" className="label">
            Name
          </label>
          <input
            id="category-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="input"
            placeholder="e.g. Sports & Fitness"
            maxLength={60}
            required
          />
        </div>
        <div>
          <label htmlFor="category-description" className="label">
            Description
          </label>
          <input
            id="category-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="input"
            placeholder="Short line shown on the category page"
            maxLength={300}
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}

      <button type="submit" disabled={pending} className="btn-primary !py-2 !text-xs">
        {pending ? 'Adding…' : 'Add category'}
      </button>
    </form>
  );
}
