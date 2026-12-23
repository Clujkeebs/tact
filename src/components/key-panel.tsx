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

const QUIET_BUTTON =
  "inline-flex min-h-10 items-center justify-center rounded-control border border-line/60 px-4 text-[13px] font-medium text-ink transition hover:border-ink/40 disabled:opacity-60";

export function KeyPanel({
  initial,
  initialPlain = null,
  variant = "card",
  onChange,
  footer,
  shown,
  onShownChange,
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
  /** Whether the new key is readable on screen. A parent that shows the key elsewhere owns this. */
  shown?: boolean;
  onShownChange?: (shown: boolean) => void;
}) {
  const router = useRouter();
  const [masked, setMasked] = useState(initial.masked);
  const [createdAt, setCreatedAt] = useState(initial.createdAt);
  const [plain, setPlain] = useState<string | null>(initialPlain);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [ownShown, setOwnShown] = useState(false);
  const plainBox = useRef<HTMLDivElement>(null);
  const focusOnPlain = useRef(false);
  const rotateButton = useRef<HTMLButtonElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  const visible = shown ?? ownShown;
  function setVisible(next: boolean) {
    setOwnShown(next);
    onShownChange?.(next);
  }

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

  // The confirm step replaces the button that opened it, so focus goes to the
  // safe choice, and back to the button when the user keeps the key.
  useEffect(() => {
    if (confirmRotate) {
      keepButton.current?.focus({ preventScroll: true });
    } else if (returnFocus.current) {
      returnFocus.current = false;
      rotateButton.current?.focus({ preventScroll: true });
    }
  }, [confirmRotate]);

  function keepKey() {
    returnFocus.current = true;
    setConfirmRotate(false);
  }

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
      // A new secret starts covered, whatever the last one was set to.
      setVisible(false);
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
      <Heading id="key-heading" className="font-heading text-base tracking-tight">
        API key
      </Heading>
      <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">
        For clients that cannot sign in. Tact keeps only a hash of the key, so the full key is shown once, when you
        create it.
      </p>

      <div className="mt-4 rounded-card border border-line/40 bg-background/50 p-4">
        {masked ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-sm text-ink [overflow-wrap:anywhere]">{masked}</p>
                {createdAt ? <p className="meta mt-1">Created {formatDate(createdAt)}</p> : null}
              </div>
              {confirmRotate ? null : (
                <button
                  ref={rotateButton}
                  type="button"
                  onClick={() => setConfirmRotate(true)}
                  className={QUIET_BUTTON}
                >
                  Rotate key
                </button>
              )}
            </div>
            {confirmRotate ? (
              <div
                role="group"
                aria-labelledby="rotate-heading"
                className="mt-4 border-t border-line/40 pt-4"
                onKeyDown={(event) => {
                  if (event.key === "Escape" && !loading) keepKey();
                }}
              >
                <p id="rotate-heading" className="text-sm font-medium text-ink">
                  Rotate this key?
                </p>
                <p className="mt-1 max-w-prose text-sm leading-relaxed text-muted">
                  The current key stops working at once, in every client that uses it. You get one new key, shown
                  once, to put in its place.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => call("keys/rotate")}
                    disabled={loading}
                    className="inline-flex min-h-10 items-center justify-center rounded-control bg-danger px-4 text-[13px] font-medium text-background disabled:opacity-60"
                  >
                    {loading ? "Rotating…" : "Rotate key"}
                  </button>
                  <button ref={keepButton} type="button" onClick={keepKey} disabled={loading} className={QUIET_BUTTON}>
                    Keep current key
                  </button>
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted">No active key yet.</p>
            <button
              type="button"
              onClick={() => call("keys")}
              disabled={loading}
              className="inline-flex min-h-10 items-center justify-center rounded-control border border-accent/70 px-4 text-[13px] font-medium text-accent transition hover:bg-accent/10 disabled:opacity-60"
            >
              {loading ? "Creating…" : "Create API key"}
            </button>
          </div>
        )}
      </div>

      {plain ? (
        <div ref={plainBox} className="mt-4 rounded-card border border-accent/40 bg-accent/5 p-4">
          <p role="status" aria-live="polite" className="text-sm font-medium text-ink">
            API key ready. Copy it now: it is not shown again.
          </p>
          {/* Covered, not removed: the text stays in the page so Copy key always copies the real key. */}
          <p
            aria-hidden={visible ? undefined : true}
            className={`mt-2 break-all font-mono text-sm text-ink ${visible ? "" : "blur-[5px]"}`}
          >
            {plain}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyButton value={plain} label="Copy key" />
            <button type="button" onClick={() => setVisible(!visible)} className={QUIET_BUTTON}>
              {visible ? "Hide key" : "Show key"}
            </button>
          </div>
          <p className="mt-3 max-w-prose text-xs leading-relaxed text-muted">
            {visible ? "" : "The key is covered on screen. Copy key still copies the real one. "}
            Keep it in your client&apos;s config or a secret manager, and never paste it into a chat.
          </p>
        </div>
      ) : null}

      {footer ? <div className="mt-4">{footer}</div> : null}

      {error ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </>
  );

  if (variant === "step") {
    return (
      <div role="group" aria-labelledby="key-heading" className={shellClass}>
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
