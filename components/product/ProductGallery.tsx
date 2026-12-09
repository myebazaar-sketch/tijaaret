'use client';

/**
 * Product image gallery. Client Component purely because selecting a thumbnail
 * is interaction; the images themselves are plain URLs from Supabase Storage.
 */

import { useState } from 'react';
import Image from 'next/image';

export function ProductGallery({ images, alt }: { images: string[]; alt: string }) {
  const [active, setActive] = useState(0);
  const current = images[active] ?? images[0] ?? null;

  return (
    <div>
      <div className="relative aspect-square overflow-hidden rounded-2xl border border-stone-200 bg-stone-100">
        {current ? (
          <Image
            src={current}
            alt={alt}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 50vw"
            className="object-cover"
          />
        ) : (
          <span className="grid h-full place-items-center text-6xl text-stone-300" aria-hidden>
            🛍️
          </span>
        )}
      </div>

      {images.length > 1 && (
        <ul className="mt-3 grid grid-cols-5 gap-2">
          {images.slice(0, 5).map((src, index) => (
            <li key={`${src}-${index}`}>
              <button
                type="button"
                onClick={() => setActive(index)}
                aria-label={`Show image ${index + 1}`}
                aria-current={index === active}
                className={`relative block aspect-square w-full overflow-hidden rounded-lg border bg-stone-100 ${
                  index === active
                    ? 'border-brand-600 ring-1 ring-brand-600'
                    : 'border-stone-200 hover:border-brand-300'
                }`}
              >
                <Image
                  src={src}
                  alt={`${alt} — thumbnail ${index + 1}`}
                  fill
                  sizes="120px"
                  className="object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
