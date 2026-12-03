"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  buildActivationSnippets,
  parseActivationSnapshot,
  type ActivationCallSummary,
} from "@/lib/activation";
import { ActivationConnected } from "./activation-connected";
import { InstallTabs } from "./install-tabs";
import { KeyPanel, type CreatedKey, type KeyInfo } from "./key-panel";

const POLL_MS = 4000;
const RETRY_MS = 10_000;
/** Let the success line be read before the meter and history refresh. */
const REFRESH_DELAY_MS = 2500;

type Live =
  | { kind: "idle" }
  | { kind: "waiting"; checkedAt: Date | null }
  | { kind: "error"; message: string };

type PollResult = "waiting" | "error" | "connected";

function StepMark({ done, label }: { done: boolean; label: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-[11px] ${
        done ? "border-accent bg-accent text-accent-ink" : "border-line/60 text-muted"
      }`}
    >
      {done ? "✓" : label}
    </span>
  );
}

/**
 * The post-signup activation surface.
 *
 * It stays mounted for the life of the dashboard page, so the one-time key in
 * its state survives the success refresh. While the account has no completed
 * call it shows the three-step flow; after one lands (or for an account that
 * already has calls) it shows a compact connected card with the key and examples.
 */
export function ActivationPanel({
  baseUrl,
  tool,
  example,
  initialKey,
  activated,
  latest,
}: {
  baseUrl: string;
  tool: string;
  example: Record<string, unknown>;
  initialKey: KeyInfo;
  activated: boolean;
  latest: ActivationCallSummary | null;
}) {
  const router = useRouter();
  const [keyInfo, setKeyInfo] = useState<KeyInfo>(initialKey);
  const hasKey = keyInfo.masked !== null;
  const [plainKey, setPlainKey] = useState<string | null>(null);
  const [connected, setConnected] = useState(activated);
  const [detected, setDetected] = useState<ActivationCallSummary | null>(null);
  const [live, setLive] = useState<Live>(
    initialKey.masked && !activated ? { kind: "waiting", checkedAt: null } : { kind: "idle" },
  );
  const [checking, setChecking] = useState(false);
  const [pollToken, setPollToken] = useState(0);
  const mounted = useRef(true);
  const connectedRef = useRef(activated);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const check = useCallback(async (): Promise<PollResult> => {
    // A late response must never undo a connected state.
    if (connectedRef.current) return "connected";
    setChecking(true);
    try {
      const response = await fetch("/api/activation", {
        cache: "no-store",
        headers: { accept: "application/json" },
      });
      const payload: unknown = await response.json().catch(() => null);
      if (connectedRef.current) return "connected";
      const snapshot = parseActivationSnapshot(payload);
      if (!response.ok || !snapshot) {
        if (mounted.current) {
          setLive({
            kind: "error",
            message:
              response.status === 401
                ? "Your session expired. Refresh the page and sign in again."
                : "The activation check did not return a usable response.",
          });
        }
        return "error";
      }
      if (snapshot.activated && snapshot.latest) {
        connectedRef.current = true;
        if (mounted.current) {
          setDetected(snapshot.latest);
          setConnected(true);
        }
        return "connected";
      }
      if (mounted.current) setLive({ kind: "waiting", checkedAt: new Date() });
      return "waiting";
    } catch {
      if (!mounted.current || connectedRef.current) return connectedRef.current ? "connected" : "error";
      setLive({ kind: "error", message: "The activation check could not be reached." });
      return "error";
    } finally {
      if (mounted.current) setChecking(false);
    }
  }, []);

  useEffect(() => {
    if (!hasKey || connected) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const loop = async () => {
      const result = await check();
      if (cancelled || result === "connected") return;
      timer = setTimeout(loop, result === "error" ? RETRY_MS : POLL_MS);
    };
    void loop();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [hasKey, connected, check, pollToken]);

  // Refresh the server-rendered meter and history once, now that a completed
  // call exists. The key lives in this component's state, so it survives.
  useEffect(() => {
    if (!detected) return;
    const timer = setTimeout(() => router.refresh(), REFRESH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [detected, router]);

  function handleKey(created: CreatedKey) {
    setKeyInfo({ masked: created.masked, createdAt: created.createdAt });
    setPlainKey(created.plain);
    if (connectedRef.current) return;
    setLive({ kind: "waiting", checkedAt: null });
    setPollToken((token) => token + 1);
  }

  const snippets = buildActivationSnippets({ baseUrl, apiKey: plainKey, tool, example });
  const call = detected ?? latest;

  if (connected) {
    return (
      <ActivationConnected
        call={call}
        detected={detected !== null}
        keyInfo={keyInfo}
        plainKey={plainKey}
        snippets={snippets}
        onChange={handleKey}
      />
    );
  }

  return (
    <section className="card p-5 sm:p-7" aria-labelledby="activation-heading">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <p className="eyebrow">Activation</p>
          <h2 id="activation-heading" className="mt-2 font-heading text-2xl font-semibold tracking-tight">
            From key to first call
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Create a key, paste one example, and this panel listens for the call. No reload required.
          </p>
        </div>
        <span className="rounded-full border border-line/50 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide text-muted">
          {hasKey ? "Listening" : "Step 1 of 3"}
        </span>
      </div>

      <ol className="mt-7 space-y-8">
        <li>
          <div className="flex items-center gap-3">
            <StepMark done={hasKey} label="1" />
            <h3 className="font-heading text-base font-semibold tracking-tight">Create your key</h3>
            <span className="ml-auto font-mono text-[10px] uppercase tracking-wide text-muted">
              {hasKey ? "Ready" : "Start here"}
            </span>
          </div>
          <div className="mt-4 space-y-4">
            <KeyPanel variant="step" initial={keyInfo} initialPlain={plainKey} onChange={handleKey} />
            {hasKey && live.kind === "error" ? (
              <div role="alert" className="rounded-xl border border-line/60 bg-surface/60 p-4">
                <p className="text-sm font-medium text-ink">The live check paused.</p>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  {live.message} It retries every 10 seconds.
                </p>
                <button
                  type="button"
                  className="btn-ghost mt-3 !px-4 !py-2 text-[13px]"
                  onClick={() => void check()}
                  disabled={checking}
                >
                  {checking ? "Checking…" : "Check now"}
                </button>
              </div>
            ) : hasKey && live.kind === "waiting" ? (
              <div className="rounded-xl border border-accent/30 bg-accent/5 p-4">
                <div className="flex items-center gap-2" role="status" aria-live="polite">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-accent motion-safe:animate-pulse"
                  />
                  <p className="text-sm font-medium text-ink">Waiting for your first call…</p>
                </div>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  Listening every 4 seconds. A cached call counts too — it proves the key works.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    className="btn-ghost !px-4 !py-2 text-[13px]"
                    onClick={() => void check()}
                    disabled={checking}
                  >
                    {checking ? "Checking…" : "Check now"}
                  </button>
                  <p className="font-mono text-[10.5px] uppercase tracking-wide text-muted">
                    {live.checkedAt
                      ? `Last checked ${live.checkedAt.toLocaleTimeString()}`
                      : "First check running"}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs leading-relaxed text-muted">
                The live check starts as soon as you create a key.
              </p>
            )}
          </div>
        </li>

        <li>
          <div className="flex items-center gap-3">
            <StepMark done={hasKey} label="2" />
            <h3 className="font-heading text-base font-semibold tracking-tight">
              Copy the MCP or curl example
            </h3>
          </div>
          <div className="mt-4">
            <InstallTabs snippets={snippets} />
            <p className="mt-2 text-xs leading-relaxed text-muted">
              {snippets.includesKey ? (
                <>
                  These examples include the key you just created. Copy it somewhere safe — it is never shown
                  again.
                </>
              ) : (
                <>
                  Shell examples read <code className="font-mono text-ink">$TASTE_API_KEY</code>; the JSON and
                  connector fields need the key pasted in. Create a key above to fill them in automatically.
                </>
              )}
            </p>
          </div>
        </li>

        <li>
          <div className="flex items-center gap-3">
            <StepMark done={false} label="3" />
            <h3 className="font-heading text-base font-semibold tracking-tight">Make your first call</h3>
          </div>
          <div className="mt-4 rounded-xl border border-line/40 bg-background/50 p-4">
            <p className="text-sm leading-relaxed text-muted">
              Run the curl above, or ask your agent to call{" "}
              <code className="font-mono text-[12px] text-ink">{tool}</code>. The live check in step 1 turns
              this panel into a connected card as soon as the call completes.
            </p>
          </div>
        </li>
      </ol>
    </section>
  );
}
