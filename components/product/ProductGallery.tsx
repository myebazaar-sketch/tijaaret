'use client';

/**
 * Product media gallery: uploaded images plus an optional YouTube video.
 *
 * The video lives in the same thumbnail strip and plays inside the main image
 * area (never opens a separate page). Thumbnails use YouTube's own still, so a
 * listing always has a visual preview even before the video is played.
 */

import { useState } from 'react';
import Image from 'next/image';
import { youtubeEmbedUrl, youtubeThumbnailUrl, youtubeWatchUrl } from '@/lib/youtube';

type Media =
  | { kind: 'image'; src: string }
  | { kind: 'video'; embed: string; thumbnail: string; watch: string };

export function ProductGallery({
  images,
  alt,
  videoUrl,
}: {
  images: string[];
  alt: string;
  videoUrl?: string | null;
}) {
  const videoThumbnail = youtubeThumbnailUrl(videoUrl);
  const videoEmbed = youtubeEmbedUrl(videoUrl, { autoplay: true });
  const videoWatch = youtubeWatchUrl(videoUrl);

  const media: Media[] = [
    ...images.map((src): Media => ({ kind: 'image', src })),
    ...(videoThumbnail && videoEmbed && videoWatch
      ? [{ kind: 'video' as const, embed: videoEmbed, thumbnail: videoThumbnail, watch: videoWatch }]
      : []),
  ];

  const [active, setActive] = useState(0);
  const current = media[active] ?? media[0] ?? null;

  // All uploaded images plus the video thumbnail (max 5 images + 1 video).
  const thumbnails = media.map((item, index) => ({ item, index }));

  return (
    <div>
      <div className="relative aspect-square overflow-hidden rounded-2xl border border-stone-200 bg-stone-100">
        {current?.kind === 'video' ? (
          <iframe
            src={current.embed}
            title={`${alt} — product video`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="h-full w-full"
          />
        ) : current?.kind === 'image' ? (
          <Image
            src={current.src}
            alt={alt}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 50vw"
            className="object-contain p-2"
          />
        ) : (
          <span className="grid h-full place-items-center text-6xl text-stone-300" aria-hidden>
            🛍️
          </span>
        )}
      </div>

      {thumbnails.length > 1 && (
        <ul
          className={`mt-3 grid gap-2 ${
            thumbnails.length > 5 ? 'grid-cols-6' : 'grid-cols-5'
          }`}
        >
          {thumbnails.map(({ item, index }) => (
            <li key={item.kind === 'video' ? `video-${item.thumbnail}` : `${item.src}-${index}`}>
              <button
                type="button"
                onClick={() => setActive(index)}
                aria-label={
                  item.kind === 'video' ? 'Play product video' : `Show image ${index + 1}`
                }
                aria-current={index === active}
                className={`relative block aspect-square w-full overflow-hidden rounded-lg border bg-stone-100 ${
                  index === active
                    ? 'border-brand-600 ring-1 ring-brand-600'
                    : 'border-stone-200 hover:border-brand-300'
                }`}
              >
                <Image
                  src={item.kind === 'video' ? item.thumbnail : item.src}
                  alt={
                    item.kind === 'video'
                      ? `${alt} — video thumbnail`
                      : `${alt} — thumbnail ${index + 1}`
                  }
                  fill
                  sizes="120px"
                  className="object-contain p-0.5"
                />
                {item.kind === 'video' && (
                  <span
                    className="absolute inset-0 grid place-items-center bg-black/20"
                    aria-hidden
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-white/90 text-[10px] text-ink">
                      ▶
                    </span>
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
