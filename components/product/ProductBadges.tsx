import { VEG_LABELS } from '@/lib/catalog';
import { certificationLabel } from '@/lib/utils';
import type { VegStatus } from '@/lib/types';

/**
 * Trust markers on a listing.
 *
 * These are declarative: they render ONLY what the seller explicitly set.
 * The platform never infers "Halal", "Veg" or any certification.
 */
export function ProductBadges({
  isVeg,
  isHalal,
  isAlcoholFree,
  certificationNote,
}: {
  isVeg: VegStatus;
  isHalal: boolean;
  isAlcoholFree: boolean;
  certificationNote?: string | null;
}) {
  const showVeg = isVeg !== 'na';
  const noteLabel = certificationLabel(certificationNote);

  if (!showVeg && !isHalal && !isAlcoholFree && !noteLabel) return null;

  return (
    <ul className="flex flex-wrap items-center gap-2">
      {showVeg && (
        <li>
          <span className="badge gap-1.5 border border-stone-200 bg-white text-ink-soft">
            <span
              aria-hidden
              className={`grid h-3.5 w-3.5 place-items-center rounded-[3px] border ${
                isVeg === 'veg' ? 'border-green-600' : 'border-red-600'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isVeg === 'veg' ? 'bg-green-600' : 'bg-red-600'
                }`}
              />
            </span>
            {VEG_LABELS[isVeg]}
          </span>
        </li>
      )}

      {isHalal && (
        <li>
          <span
            className="badge gap-1 border border-brand-200 bg-brand-50 font-semibold text-brand-800"
            aria-label="Halal"
          >
            {/* Crescent bubble — the mark sellers declared for this product. */}
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              fill="currentColor"
              className="h-3.5 w-3.5 shrink-0 text-brand-600"
            >
              <path d="M15.6 2.4a9.6 9.6 0 1 0 6 17.2 8 8 0 0 1-6-17.2Z" />
            </svg>
            Halal
          </span>
        </li>
      )}

      {isAlcoholFree && (
        <li>
          <span className="badge border border-stone-200 bg-stone-50 text-ink-soft">
            Alcohol Free
          </span>
        </li>
      )}

      {noteLabel && (
        <li>
          <span className="badge border border-stone-200 bg-white text-ink-soft">{noteLabel}</span>
        </li>
      )}
    </ul>
  );
}
