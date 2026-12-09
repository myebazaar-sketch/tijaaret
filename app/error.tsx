'use client';

import { useEffect } from 'react';

/** Route-level error boundary. Must be a Client Component. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Wire this to your observability provider (Sentry, Logtail, …) later.
    console.error(error);
  }, [error]);

  return (
    <div className="grid min-h-[70vh] place-items-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-bold text-ink">Something went wrong</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-mute">
          The page failed to load. This is usually temporary.
        </p>
        {error.digest && (
          <p className="mt-2 font-mono text-xs text-stone-400">ref: {error.digest}</p>
        )}
        <button type="button" onClick={reset} className="btn-primary mt-8">
          Try again
        </button>
      </div>
    </div>
  );
}
