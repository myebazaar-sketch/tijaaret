/**
 * YouTube helpers — client-safe and server-safe.
 *
 * Sellers paste a normal watch link, a Shorts link, or an embed link. Only the
 * 11-character video id matters for embedding and thumbnails.
 */

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

export function parseYouTubeId(input: string | null | undefined): string | null {
  const value = (input ?? '').trim();
  if (!value) return null;

  // Sellers may paste just the id.
  if (VIDEO_ID.test(value)) return value;

  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    const host = url.hostname.replace(/^www\./i, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = url.pathname.split('/').filter(Boolean)[0];
      return id && VIDEO_ID.test(id) ? id : null;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      if (url.pathname === '/watch') {
        const id = url.searchParams.get('v');
        return id && VIDEO_ID.test(id) ? id : null;
      }

      const parts = url.pathname.split('/').filter(Boolean);
      const kind = parts[0]?.toLowerCase();
      if (kind === 'shorts' || kind === 'embed' || kind === 'live' || kind === 'v') {
        const id = parts[1];
        return id && VIDEO_ID.test(id) ? id : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function youtubeWatchUrl(input: string | null | undefined): string | null {
  const id = parseYouTubeId(input);
  return id ? `https://www.youtube.com/watch?v=${id}` : null;
}

/** HQ thumbnail (480×360) — exists for both normal videos and Shorts. */
export function youtubeThumbnailUrl(input: string | null | undefined): string | null {
  const id = parseYouTubeId(input);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}

export function youtubeEmbedUrl(
  input: string | null | undefined,
  { autoplay = false }: { autoplay?: boolean } = {},
): string | null {
  const id = parseYouTubeId(input);
  if (!id) return null;

  const params = new URLSearchParams({ rel: '0', modestbranding: '1' });
  if (autoplay) params.set('autoplay', '1');

  return `https://www.youtube-nocookie.com/embed/${id}?${params.toString()}`;
}
