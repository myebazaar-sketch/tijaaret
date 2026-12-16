'use client';

/**
 * One share icon → a small social picker (Facebook, X, LinkedIn, Tumblr,
 * Pinterest, WhatsApp, Instagram) + copy link.
 *
 * No third-party plugin is involved: every network is a plain share URL opened
 * in a popup window. Instagram is the one exception — it deliberately has no
 * web "compose" URL, so we use the native share sheet on phones and a
 * download-image + copy-caption helper on desktop.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

export interface ShareButtonProps {
  /** Absolute URL of the page being shared. */
  url: string;
  title: string;
  /** One-line blurb used as the post text. */
  text?: string | null;
  /** Absolute image URL (used by Pinterest + the Instagram helper). */
  image?: string | null;
  /** Related search tags, turned into hashtags for Instagram. */
  tags?: string[];
  label?: string;
  className?: string;
}

type NetworkKey =
  | 'facebook'
  | 'x'
  | 'linkedin'
  | 'tumblr'
  | 'pinterest'
  | 'whatsapp'
  | 'instagram';

interface Network {
  key: NetworkKey;
  label: string;
  /** Tile colour; Instagram uses its gradient instead. */
  colour: string;
}

const NETWORKS: Network[] = [
  { key: 'facebook', label: 'Facebook', colour: '#1877F2' },
  { key: 'x', label: 'X', colour: '#0F1419' },
  { key: 'linkedin', label: 'LinkedIn', colour: '#0A66C2' },
  { key: 'tumblr', label: 'Tumblr', colour: '#36465D' },
  { key: 'pinterest', label: 'Pinterest', colour: '#E60023' },
  { key: 'whatsapp', label: 'WhatsApp', colour: '#25D366' },
  { key: 'instagram', label: 'Instagram', colour: '#E1306C' },
];

function enc(value: string): string {
  return encodeURIComponent(value);
}

function shareHref(key: NetworkKey, url: string, title: string, text: string, image: string): string {
  switch (key) {
    case 'facebook':
      return `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`;
    case 'x':
      return `https://twitter.com/intent/tweet?url=${enc(url)}&text=${enc(text)}`;
    case 'linkedin':
      return `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}`;
    case 'tumblr':
      return `https://www.tumblr.com/widgets/share/tool?canonicalUrl=${enc(url)}&title=${enc(
        title,
      )}&caption=${enc(text)}`;
    case 'pinterest':
      return `https://pinterest.com/pin/create/button/?url=${enc(url)}&media=${enc(
        image,
      )}&description=${enc(text)}`;
    case 'whatsapp':
      return `https://wa.me/?text=${enc(`${text}\n${url}`)}`;
    default:
      return url;
  }
}

function hashtagsFrom(tags: string[]): string {
  return tags
    .map((tag) => tag.replace(/[^a-zA-Z0-9]/g, ''))
    .filter(Boolean)
    .slice(0, 8)
    .map((tag) => `#${tag}`)
    .join(' ');
}

/** Opens a centred 640×600 popup; must be called directly from a click. */
function openPopup(href: string) {
  const width = 640;
  const height = 600;
  const left = Math.max(0, Math.round((window.screen.width - width) / 2));
  const top = Math.max(0, Math.round((window.screen.height - height) / 2));
  window.open(
    href,
    'tijaaret-share',
    `popup=yes,width=${width},height=${height},left=${left},top=${top},noopener,noreferrer`,
  );
}

function Glyph({ network }: { network: NetworkKey | 'copy' }) {
  switch (network) {
    case 'facebook':
      return <span className="font-serif text-[22px] font-bold leading-none">f</span>;
    case 'x':
      return <span className="text-lg font-bold leading-none">X</span>;
    case 'linkedin':
      return <span className="text-[13px] font-extrabold leading-none tracking-tight">in</span>;
    case 'tumblr':
      return <span className="font-serif text-[22px] font-bold leading-none">t</span>;
    case 'pinterest':
      return <span className="font-serif text-[20px] font-bold leading-none">P</span>;
    case 'whatsapp':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
          <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5.1-1.3A10 10 0 1 0 12 2Zm5.2 14.1c-.2.6-1.2 1.2-1.7 1.2-.5.1-1 .1-1.7-.1a12.3 12.3 0 0 1-5.9-5.2c-.4-.7-.7-1.5-.7-2.2 0-.7.4-1.4.8-1.8.2-.2.4-.3.6-.3h.5c.2 0 .4 0 .5.4l.7 1.7c.1.2 0 .4-.1.6l-.5.6c-.1.2-.2.3-.1.5.4.8 1.6 2 2.4 2.3.2.1.3.1.5-.1l.6-.7c.1-.2.3-.2.5-.1l1.6.8c.2.1.4.2.4.3.1.2.1.5-.1.8Z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden
        >
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'copy':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M10 13a5 5 0 0 0 7.1 0l1.4-1.4a5 5 0 0 0-7.1-7.1L10 5.9" />
          <path d="M14 11a5 5 0 0 0-7.1 0L5.5 12.4a5 5 0 0 0 7.1 7.1L14 18.1" />
        </svg>
      );
    default:
      return null;
  }
}

export function ShareButton({
  url,
  title,
  text,
  image,
  tags = [],
  label = 'Share',
  className = '',
}: ShareButtonProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [captionCopied, setCaptionCopied] = useState(false);
  const [instaHelp, setInstaHelp] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const blurb = (text ?? '').trim() || `${title} on Tijaaret`;
  const caption = useMemo(() => {
    const hashtags = hashtagsFrom(tags);
    return [`${title}`, blurb, url, hashtags].filter(Boolean).join('\n\n');
  }, [title, blurb, url, tags]);

  useEffect(() => {
    setCanNativeShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  }, []);

  // Escape closes the dialog; body scroll pauses while it is open.
  useEffect(() => {
    if (!open) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();

    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  function openDialog() {
    setCopied(false);
    setCaptionCopied(false);
    setInstaHelp(false);
    setOpen(true);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Older browsers: fall back to a temporary textarea.
      const area = document.createElement('textarea');
      area.value = url;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } finally {
        document.body.removeChild(area);
      }
    }
  }

  async function copyCaption() {
    try {
      await navigator.clipboard.writeText(caption);
      setCaptionCopied(true);
      setTimeout(() => setCaptionCopied(false), 2000);
    } catch {
      // Clipboard unavailable — the caption is visible below and can be selected.
    }
  }

  async function shareInstagram() {
    // Phones and tablets: the native sheet lets the user pick Instagram and
    // compose a post with this link/caption.
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text: caption, url });
        return;
      } catch {
        // User cancelled or the sheet is unavailable → show the desktop helper.
      }
    }
    setInstaHelp(true);
  }

  async function shareImageToWhatsApp(): Promise<'done' | 'cancelled' | 'unavailable'> {
    if (!image) return 'unavailable';
    if (
      typeof navigator === 'undefined' ||
      typeof navigator.share !== 'function' ||
      typeof navigator.canShare !== 'function'
    ) {
      return 'unavailable';
    }

    try {
      const response = await fetch(image, { mode: 'cors', credentials: 'omit' });
      if (!response.ok) return 'unavailable';

      const blob = await response.blob();
      if (!blob.type.startsWith('image/')) return 'unavailable';

      const extension = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
      const safeTitle = title.replace(/[^a-zA-Z0-9\s-]/g, '').trim().slice(0, 40) || 'product';
      const file = new File([blob], `${safeTitle}.${extension}`, { type: blob.type });

      if (!navigator.canShare({ files: [file] })) return 'unavailable';

      await navigator.share({ files: [file], title, text: `${title}\n${blurb}\n${url}` });
      return 'done';
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return 'cancelled';
      return 'unavailable';
    }
  }

  async function handleNetwork(key: NetworkKey) {
    if (key === 'instagram') {
      void shareInstagram();
      return;
    }

    if (key === 'whatsapp') {
      const result = await shareImageToWhatsApp();
      if (result === 'done') {
        setOpen(false);
        return;
      }
      if (result === 'cancelled') return;
    }

    openPopup(shareHref(key, url, title, blurb, image ?? ''));
  }

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className={`btn-secondary ${className}`}
        aria-haspopup="dialog"
        aria-label={`${label} — ${title}`}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          aria-hidden
        >
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <line x1="8.6" y1="10.5" x2="15.4" y2="6.5" />
          <line x1="8.6" y1="13.5" x2="15.4" y2="17.5" />
        </svg>
        <span>{label}</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-heading"
            tabIndex={-1}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl outline-none"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="share-heading" className="text-base font-bold text-ink">
                  Share
                </h2>
                <p className="mt-0.5 line-clamp-1 text-xs text-ink-mute">{title}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close share dialog"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-mute hover:bg-stone-100"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-1.5">
              {NETWORKS.map((network) => (
                <button
                  key={network.key}
                  type="button"
                  onClick={() => void handleNetwork(network.key)}
                  className="flex flex-col items-center gap-1.5 rounded-xl px-1 py-2 text-center transition-colors hover:bg-stone-50"
                >
                  <span
                    className="grid h-11 w-11 place-items-center rounded-full text-white shadow-sm"
                    style={
                      network.key === 'instagram'
                        ? {
                            background:
                              'radial-gradient(circle at 30% 107%, #fdf497 0%, #fd5949 45%, #d6249f 60%, #285AEB 90%)',
                          }
                        : { backgroundColor: network.colour }
                    }
                  >
                    <Glyph network={network.key} />
                  </span>
                  <span className="text-[11px] font-medium text-ink-soft">{network.label}</span>
                </button>
              ))}

              <button
                type="button"
                onClick={copyLink}
                className="flex flex-col items-center gap-1.5 rounded-xl px-1 py-2 text-center transition-colors hover:bg-stone-50"
              >
                <span className="grid h-11 w-11 place-items-center rounded-full bg-stone-600 text-white shadow-sm">
                  <Glyph network="copy" />
                </span>
                <span className="text-[11px] font-medium text-ink-soft">
                  {copied ? 'Copied!' : 'Copy link'}
                </span>
              </button>
            </div>

            {canNativeShare && (
              <button
                type="button"
                onClick={() =>
                  void navigator.share({ title, text: caption, url }).catch(() => undefined)
                }
                className="btn-secondary mt-3 w-full !py-2 !text-xs"
              >
                More sharing options…
              </button>
            )}

            {instaHelp && (
              <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs text-ink-soft">
                <p className="font-semibold text-ink">Instagram</p>
                <p className="mt-1 leading-relaxed">
                  Instagram does not let a website create a post for you. Take the image and caption
                  below, then paste them in the Instagram app — it is one step:
                </p>
                <pre className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap rounded-lg bg-white p-2 font-sans text-[11px] text-ink-soft">
                  {caption}
                </pre>
                <div className="mt-2 flex flex-wrap gap-2">
                  {image && (
                    <a
                      href={image}
                      download
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-semibold text-ink hover:border-brand-400"
                    >
                      Download image
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={copyCaption}
                    className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 font-semibold text-ink hover:border-brand-400"
                  >
                    {captionCopied ? 'Caption copied!' : 'Copy caption'}
                  </button>
                  <a
                    href="https://www.instagram.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg bg-brand-600 px-2.5 py-1.5 font-semibold text-white hover:bg-brand-700"
                  >
                    Open Instagram
                  </a>
                </div>
              </div>
            )}

            <p className="mt-3 text-center text-[11px] text-ink-mute">
              Opens a small window — no account is connected to Tijaaret.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
