import { cn } from '@/lib/utils';

/**
 * Read-only star rating. Renders filled stars plus the numeric value, and is
 * used on product pages, store pages and review lists.
 */
export function StarRating({
  value,
  count,
  size = 'sm',
  className,
}: {
  value: number;
  /** When provided, renders "(count)" after the number. */
  count?: number;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const safe = Number.isFinite(value) ? Math.max(0, Math.min(5, value)) : 0;

  return (
    <span
      className={cn('inline-flex items-center gap-1.5', className)}
      aria-label={`Rated ${safe.toFixed(1)} out of 5${count ? ` from ${count} reviews` : ''}`}
    >
      <span aria-hidden className={size === 'md' ? 'text-base' : 'text-sm'}>
        {[1, 2, 3, 4, 5].map((star) => (
          <span
            key={star}
            className={star <= Math.round(safe) ? 'text-gold-500' : 'text-stone-300'}
          >
            ★
          </span>
        ))}
      </span>
      <span className={cn('font-medium text-ink', size === 'md' ? 'text-sm' : 'text-xs')}>
        {safe.toFixed(1)}
        {typeof count === 'number' && (
          <span className="ml-1 font-normal text-ink-mute">({count})</span>
        )}
      </span>
    </span>
  );
}
