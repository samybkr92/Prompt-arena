'use client';

import { useEffect } from 'react';

/**
 * Route-level error boundary. Next.js renders this instead of a blank screen
 * when a client render throws, and `reset()` retries without a full reload.
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[promptarena]', error);
  }, [error]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">Something broke</h1>
      <p className="mt-2 max-w-sm text-[13px] text-muted-foreground">
        An unexpected error stopped the page from rendering. Trying again usually clears it.
      </p>
      {error.digest && (
        <p className="mt-3 font-mono text-[11px] text-muted-foreground/70">
          ref {error.digest}
        </p>
      )}
      <button
        type="button"
        onClick={reset}
        className="mt-7 inline-flex h-10 items-center rounded-lg bg-primary px-5 text-[13px] font-medium text-primary-foreground transition-opacity hover:opacity-90"
      >
        Try again
      </button>
    </div>
  );
}
