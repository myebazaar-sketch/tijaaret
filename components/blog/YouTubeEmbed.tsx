import { youtubeEmbedUrl } from '@/lib/youtube';

/** Responsive YouTube embed used on blog posts. */
export function YouTubeEmbed({
  url,
  title,
  className = '',
}: {
  url: string | null | undefined;
  title: string;
  className?: string;
}) {
  const embed = youtubeEmbedUrl(url);
  if (!embed) return null;

  return (
    <div
      className={`relative aspect-video overflow-hidden rounded-xl border border-stone-200 bg-black ${className}`.trim()}
    >
      <iframe
        src={embed}
        title={title}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        className="absolute inset-0 h-full w-full"
      />
    </div>
  );
}
