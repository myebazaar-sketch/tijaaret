'use client';

/**
 * Review form (1-5 stars + comment).
 *
 * The server enforces the "delivered only" rule; this component just collects
 * the input and shows the returned message.
 */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { submitReview } from '@/lib/actions/reviews';

export function ReviewForm({
  productId,
  productName,
}: {
  productId: string;
  productName: string;
}) {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  const active = hovered || rating;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (rating < 1) {
      setError('Choose a star rating first.');
      return;
    }

    startTransition(async () => {
      const result = await submitReview({ productId, rating, comment });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDone(true);
      router.refresh();
    });
  }

  if (done) {
    return (
      <p className="rounded-lg bg-brand-50 px-3 py-2 text-xs font-medium text-brand-800">
        Thanks! Your review will show after approval.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {productName && <p className="text-xs font-medium text-ink-mute">{productName}</p>}
      <div>
        <span className="label">Your rating</span>
        <div className="flex items-center gap-1" role="radiogroup" aria-label="Star rating">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={rating === star}
              aria-label={`${star} star${star > 1 ? 's' : ''}`}
              onMouseEnter={() => setHovered(star)}
              onMouseLeave={() => setHovered(0)}
              onClick={() => setRating(star)}
              className={`text-2xl leading-none transition-colors ${
                star <= active ? 'text-gold-500' : 'text-stone-300'
              }`}
            >
              ★
            </button>
          ))}
        </div>
      </div>

      <div>
        <label htmlFor={`comment-${productId}`} className="label">
          Your review (optional)
        </label>
        <textarea
          id={`comment-${productId}`}
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          rows={3}
          maxLength={1000}
          className="input resize-y"
          placeholder="How was the quality, packaging and delivery?"
        />
      </div>

      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}

      <button type="submit" disabled={pending} className="btn-primary !py-2 !text-xs">
        {pending ? 'Posting…' : 'Post review'}
      </button>
    </form>
  );
}
