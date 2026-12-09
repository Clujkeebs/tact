"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * Start a Studio project with a POST (never a GET link, which a prefetch could
 * trigger). Signed-out visitors are sent to sign in and back.
 */
export function StudioNewButton({
  template,
  kind,
  label,
  className = "btn-primary !min-h-0 !py-2.5",
  returnTo,
}: {
  template?: string;
  kind?: string;
  label: string;
  className?: string;
  returnTo: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(template ? { template } : { kind }),
      });
      if (response.status === 401) {
        router.push(`/login?next=${encodeURIComponent(returnTo)}`);
        return;
      }
      const payload = (await response.json()) as { project?: { id: string }; error?: { message?: string } };
      if (!response.ok || !payload.project) {
        setError(payload.error?.message ?? "Could not start the project.");
        return;
      }
      router.push(`/studio/${payload.project.id}`);
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" onClick={() => void start()} disabled={busy} className={`${className} disabled:opacity-60`}>
        {busy ? "Opening Studio…" : label}
      </button>
      {error ? (
        <span role="alert" className="text-xs text-danger">
          {error}
        </span>
      ) : null}
    </span>
  );
}
