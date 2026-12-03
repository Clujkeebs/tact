"use client";

import Link from "next/link";
import { StatusScreen } from "@/components/status-screen";

/**
 * Segment-level 500. Next renders this when a server component in the route
 * throws. The error message itself is not shown (it can leak internals); the
 * digest is the handle support needs.
 */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <StatusScreen
      code="500"
      eyebrow="Something broke"
      title="That one is on us."
      description="The page failed while rendering. Nothing you did caused it, and your account and API keys are safe. Try again — if it persists, the status endpoint shows whether the API itself is healthy."
      detail={
        error.digest ? (
          <p className="font-mono text-[11px] uppercase tracking-wide text-muted">Digest {error.digest}</p>
        ) : null
      }
      actions={
        <>
          <button type="button" onClick={() => reset()} className="btn-primary">
            Try again
          </button>
          <Link href="/" className="btn-ghost">
            Back home
          </Link>
        </>
      }
    />
  );
}
