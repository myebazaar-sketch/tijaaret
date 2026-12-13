'use client';

/**
 * Ask-the-seller form on a used listing.
 * Comments replace the cart — a used item is agreed face to face.
 */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { addProductComment } from '@/lib/actions/comments';

export function CommentForm({ productId }: { productId: string }) {
  const router = useRouter();
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = await addProductComment(productId, body);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setBody('');
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4">
      <label htmlFor="comment-body" className="label">
        Ask the seller a question
      </label>
      <textarea
        id="comment-body"
        value={body}
        onChange={(event) => setBody(event.target.value)}
        rows={3}
        maxLength={1000}
        className="input resize-y"
        placeholder="Is it still available? Can I see it this weekend?"
        required
      />
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="text-xs text-ink-mute">{body.length}/1000</span>
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? 'Posting…' : 'Post comment'}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs text-red-600">
          {error}
        </p>
      )}
    </form>
  );
}
