'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { HeroBanner } from '@/lib/queries/banners';

/**
 * Homepage hero carousel.
 *
 * Slides come from the `banners` table (managed in /admin/banners). When no
 * banner is active the brand slide is shown, so the top of the page is never
 * empty. Autoplay pauses on hover/focus and is skipped entirely for visitors
 * who ask for reduced motion. The first slide is the LCP image, so it is
 * eager-loaded with an explicit fetch priority.
 */

interface Slide {
  id: string;
  title: string;
  subtitle: string | null;
  buttonText: string | null;
  /** Internal path or absolute URL — anything else is dropped. */
  link: string | null;
  image: string | null;
}

const AUTOPLAY_MS = 5500;

const FALLBACK_SLIDE: Slide = {
  id: 'brand',
  title: 'Niyat Saaf, Deal Laajawab.',
  subtitle:
    'Verified sellers, honest prices and har deal mein barakah — attars, dates, halal foods, modest wear and more.',
  buttonText: 'Shop Now',
  link: '/search',
  image: '/hero.jpg',
};

/** Only absolute URLs or /public paths can be handed to next/image. */
function usableImage(src: string | null): string | null {
  if (!src) return null;
  return src.startsWith('http://') || src.startsWith('https://') || src.startsWith('/') ? src : null;
}

/** Banners are admin-entered; only known-safe link shapes are rendered. */
function usableLink(link: string | null): string | null {
  if (!link) return null;
  const value = link.trim();
  return value.startsWith('/') || value.startsWith('https://') || value.startsWith('http://')
    ? value
    : null;
}

function isExternal(href: string): boolean {
  return href.startsWith('https://') || href.startsWith('http://');
}

export function Hero({ banners }: { banners: HeroBanner[] }) {
  const slides = useMemo<Slide[]>(() => {
    const fromDb: Slide[] = banners.map((banner) => ({
      id: banner.id,
      title: banner.title,
      subtitle: banner.subtitle?.trim() || null,
      buttonText: banner.button_text?.trim() || null,
      link: usableLink(banner.link),
      image: usableImage(banner.image),
    }));
    return fromDb.length > 0 ? fromDb : [FALLBACK_SLIDE];
  }, [banners]);

  const count = slides.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const goTo = useCallback(
    (next: number) => setIndex(((next % count) + count) % count),
    [count],
  );

  // Keep the index valid if the banner list changes between rebuilds.
  useEffect(() => {
    setIndex((current) => (current >= count ? 0 : current));
  }, [count]);

  useEffect(() => {
    if (count < 2 || paused) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const timer = window.setInterval(() => setIndex((current) => (current + 1) % count), AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  const headingClass =
    'text-[24px] font-bold leading-[1.12] tracking-tight text-white sm:text-3xl lg:text-[40px]';

  return (
    <section role="region" aria-roledescription="carousel" aria-label="Featured offers" className="bg-white pt-4 sm:pt-5">
      <div className="container-page">
        <div
          className="relative isolate overflow-hidden rounded-2xl border border-line bg-brand-900"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
          onKeyDown={(event) => {
            if (count < 2) return;
            if (event.key === 'ArrowLeft') {
              event.preventDefault();
              goTo(index - 1);
            } else if (event.key === 'ArrowRight') {
              event.preventDefault();
              goTo(index + 1);
            }
          }}
        >
          <div className="relative grid sm:min-h-[320px] lg:min-h-[420px]">
            {slides.map((slide, slideIndex) => {
              const active = slideIndex === index;

              return (
                <div
                  key={slide.id}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`Slide ${slideIndex + 1} of ${count}`}
                  aria-hidden={!active}
                  className={`relative col-start-1 row-start-1 flex flex-col overflow-hidden transition-opacity duration-700 sm:flex-row sm:items-center ${
                    active ? 'opacity-100' : 'pointer-events-none opacity-0'
                  }`}
                >
                  {slide.image ? (
                    <>
                      {/* Mobile: wide banner shown at its own 8:3 ratio so nothing is cropped.
                          sm+: fills the hero behind the copy, anchored right so subjects stay visible. */}
                      <div className="relative aspect-[8/3] w-full sm:absolute sm:inset-0 sm:aspect-auto">
                        <Image
                          src={slide.image}
                          alt=""
                          fill
                          sizes="(max-width: 1500px) 100vw, 1500px"
                          priority={slideIndex === 0}
                          loading={slideIndex === 0 ? 'eager' : 'lazy'}
                          fetchPriority={slideIndex === 0 ? 'high' : 'auto'}
                          className="object-cover object-right"
                        />
                      </div>
                      {/* Gradient keeps the copy readable over any banner image. */}
                      <div className="absolute inset-0 hidden bg-gradient-to-r from-ink/80 via-ink/45 to-transparent sm:block" />
                    </>
                  ) : (
                    <div className="absolute inset-0 bg-gradient-to-br from-brand-600 via-brand-700 to-brand-900" />
                  )}

                  <div
                    className={`relative max-w-lg p-5 sm:p-8 lg:p-12 ${
                      slide.image ? 'bg-brand-900 sm:bg-transparent' : ''
                    }`}
                  >
                    {slideIndex === 0 ? (
                      <h1 className={headingClass}>{slide.title}</h1>
                    ) : (
                      <p className={headingClass}>{slide.title}</p>
                    )}

                    {slide.subtitle && (
                      <p className="mt-2 max-w-md text-xs leading-relaxed text-white/85 sm:mt-3 sm:text-sm lg:text-base">
                        {slide.subtitle}
                      </p>
                    )}

                    <div className="mt-4 flex flex-wrap gap-2 sm:mt-6 sm:gap-3">
                      {slide.link && slide.buttonText ? (
                        isExternal(slide.link) ? (
                          <a
                            href={slide.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            tabIndex={active ? 0 : -1}
                            className="btn-gold px-5 sm:px-6"
                          >
                            {slide.buttonText}
                          </a>
                        ) : (
                          <Link
                            href={slide.link}
                            tabIndex={active ? 0 : -1}
                            className="btn-gold px-5 sm:px-6"
                          >
                            {slide.buttonText}
                          </Link>
                        )
                      ) : null}

                      {slideIndex === 0 && (
                        <Link
                          href="/become-a-seller"
                          tabIndex={active ? 0 : -1}
                          className="btn border border-white/40 bg-white/10 px-5 text-white backdrop-blur hover:bg-white/20 sm:px-6"
                        >
                          Become a Seller
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {count > 1 && (
            <>
              <button
                type="button"
                onClick={() => goTo(index - 1)}
                aria-label="Previous slide"
                className="absolute left-2 top-1/2 hidden -translate-y-1/2 place-items-center rounded-full bg-white/85 p-2 text-ink shadow transition hover:bg-white sm:left-3 sm:grid"
              >
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                >
                  <path d="m14.5 5-7 7 7 7" />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => goTo(index + 1)}
                aria-label="Next slide"
                className="absolute right-2 top-1/2 hidden -translate-y-1/2 place-items-center rounded-full bg-white/85 p-2 text-ink shadow transition hover:bg-white sm:right-3 sm:grid"
              >
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                >
                  <path d="m9.5 5 7 7-7 7" />
                </svg>
              </button>

              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 sm:bottom-4">
                {slides.map((slide, slideIndex) => (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => goTo(slideIndex)}
                    aria-label={`Go to slide ${slideIndex + 1}`}
                    aria-current={slideIndex === index ? 'true' : undefined}
                    className={`h-1.5 rounded-full transition-all ${
                      slideIndex === index ? 'w-6 bg-white' : 'w-1.5 bg-white/50 hover:bg-white/80'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
