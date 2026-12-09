"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { formatDate } from "@/lib/format";
import { CopyButton } from "./copy-button";

export interface KeyInfo {
  masked: string | null;
  createdAt: string | null;
}

export interface CreatedKey {
  plain: string;
  masked: string;
  createdAt: string;
}

export function KeyPanel({
  initial,
  initialPlain = null,
  variant = "card",
  onChange,
  footer,
}: {
  initial: KeyInfo;
  /** A key created earlier in this page session, so a remount keeps showing it. */
  initialPlain?: string | null;
  /** `step` drops the card shell so the panel can sit inside the activation flow. */
  variant?: "card" | "step";
  /** Fires once per create/rotate, for a parent that builds keyed examples. */
  onChange?: (key: CreatedKey) => void;
  /** Live status at the point of action, so it is visible where focus lands. */
  footer?: ReactNode;
}) {
  const router = useRouter();
  const [masked, setMasked] = useState(initial.masked);
  const [createdAt, setCreatedAt] = useState(initial.createdAt);
  const [plain, setPlain] = useState<string | null>(initialPlain);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const plainBox = useRef<HTMLDivElement>(null);
  const focusOnPlain = useRef(false);

  // Move focus only when this component created or rotated the key, never when
  // it remounts with an existing plaintext key (the activation poll would
  // otherwise steal focus). The secret itself is never announced.
  useEffect(() => {
    if (!plain || !focusOnPlain.current) return;
    focusOnPlain.current = false;
    const button = plainBox.current?.querySelector("button");
    button?.focus({ preventScroll: true });
    // Centre the copy action so the key and the live status beside it are on
    // screen at 375px instead of leaving the status below the fold.
    button?.scrollIntoView({ block: "center" });
  }, [plain]);

  async function call(endpoint: "keys" | "keys/rotate") {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const payload = (await response.json()) as {
        key?: { plain: string; masked: string; created_at: string };
        error?: { message?: string };
      };
      if (!response.ok || !payload.key) {
        setError(payload.error?.message ?? "Could not create a key.");
        return;
      }
      const created: CreatedKey = {
        plain: payload.key.plain,
        masked: payload.key.masked,
        createdAt: payload.key.created_at,
      };
      focusOnPlain.current = true;
      setPlain(created.plain);
      setMasked(created.masked);
      setCreatedAt(created.createdAt);
      setConfirmRotate(false);
      onChange?.(created);
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setLoading(false);
    }
  }

  const Heading = variant === "step" ? "h4" : "h2";
  const shellClass = variant === "card" ? "card p-5" : "";

  const content = (
    <>
      <div className="flex items-start justify-between gap-4">
        <div>
          <Heading id="key-heading" className="font-heading text-base tracking-tight">
            API key
          </Heading>
          <p className="mt-1 text-sm text-muted">
            Hashed at rest. Shown once. Use it as a Bearer token for REST and MCP.
          </p>
        </div>
        <span className="rounded-full border border-line/50 px-2 py-1 font-mono text-[10px] uppercase tracking-wide text-muted">
          tct_live
        </span>
      </div>

      <div className="mt-4 rounded-card border border-line/40 bg-background/50 p-4">
        {masked ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-sm text-ink">{masked}</p>
              {createdAt ? (
                <p className="mt-1 font-mono text-[10px] uppercase tracking-wide text-muted">
                  created {formatDate(createdAt)}
                </p>
              ) : null}
            </div>
            {confirmRotate ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => call("keys/rotate")}
                  disabled={loading}
                  className="rounded-full bg-danger px-3 py-1.5 text-xs font-medium text-background disabled:opacity-60"
                >
                  {loading ? "Rotating…" : "Yes, revoke and create"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRotate(false)}
                  className="rounded-full border border-line/50 px-3 py-1.5 text-xs text-muted"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmRotate(true)}
                className="rounded-full border border-line/60 px-3 py-1.5 text-xs text-ink transition hover:border-ink/40"
              >
                Rotate key
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">No active key yet.</p>
            <button
              type="button"
              onClick={() => call("keys")}
              disabled={loading}
              className="rounded-full bg-accent px-4 py-2 text-xs font-medium text-accent-ink disabled:opacity-60"
            >
              {loading ? "Creating…" : "Create API key"}
            </button>
          </div>
        )}
      </div>

      {plain ? (
        <div ref={plainBox} className="mt-4 rounded-card border border-accent/40 bg-accent/5 p-4">
          <div className="flex items-center justify-between gap-3">
            <p
              role="status"
              aria-live="polite"
              className="font-mono text-[10px] uppercase tracking-wide text-accent"
            >
              API key ready — copy it now, it is not shown again
            </p>
            <CopyButton value={plain} label="Copy key" />
          </div>
          <p className="mt-2 break-all font-mono text-sm text-ink">{plain}</p>
          <p className="mt-2 text-xs text-muted">
            This is the only time the key is shown. Store it in your agent&apos;s MCP config or a secret manager.
          </p>
        </div>
      ) : null}

      {footer ? <div className="mt-4">{footer}</div> : null}

      {error ? <p className="mt-3 text-xs text-danger">{error}</p> : null}
    </>
  );

  if (variant === "step") {
    return (
      <div aria-labelledby="key-heading" className={shellClass}>
        {content}
      </div>
    );
  }

  return (
    <section aria-labelledby="key-heading" className={shellClass}>
      {content}
    </section>
  );
}
