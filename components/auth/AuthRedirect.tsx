'use client';

/**
 * Shows the loading screen for a beat, then sends the freshly logged-in user
 * to their destination. Also clears the one-off seller intent marker.
 */

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export function AuthRedirect({ next }: { next: string }) {
  const router = useRouter();

  useEffect(() => {
    window.localStorage.removeItem('tijaaret_intent');
    const timer = window.setTimeout(() => router.replace(next), 450);
    return () => window.clearTimeout(timer);
  }, [next, router]);

  return null;
}
