"use client";

import type { InstallClient } from "@/lib/install-client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ACTIVATION_TOOL,
  buildActivationSnippets,
  parseActivationSnapshot,
  type ActivationCallSummary,
} from "@/lib/activation";
import { formatTime } from "@/lib/format";
import { ActivationConnected, StepMark } from "./activation-connected";
import { AgentFirstPrompt } from "./agent-first-prompt";
import { InstallTabs } from "./install-tabs";
import { KeyPanel, type CreatedKey, type KeyInfo } from "./key-panel";

const POLL_MS = 4000;
const RETRY_MS = 10_000;
/** Let the success line be read before the meter and history refresh. */
const REFRESH_DELAY_MS = 2500;

type Live = { kind: "waiting"; checkedAt: Date | null } | { kind: "error"; message: string };

type PollResult = "waiting" | "error" | "connected";

/**
 * The post-signup activation surface.
 *
 * It stays mounted for the life of the dashboard page, so the one-time key in
 * its state survives the success refresh. Until the account's agent has
 * started a task through Tact it shows the two steps that get it there:
 * connect a client, paste the first prompt. The proof is the first completed
 * `start` call, which needs no key when the client signs in, so the live check
 * runs from the moment the page opens. After it, the panel becomes the
 * connected card with what to do next.
 */
export function ActivationPanel({
  baseUrl,
  initialKey,
  activated,
  result,
  initialClient,
  runs,
  rules,
}: {
  baseUrl: string;
  initialKey: KeyInfo;
  activated: boolean;
  /** How many runs the account's run log holds. Marks "run a second task" done. */
  runs: number;
  initialClient?: InstallClient;
  result?: "reported" | "incomplete" | "waiting";
  /** How many rules the account has stated. Marks "state a rule" done. */
  rules: number;
}) {
  const router = useRouter();
  const [keyInfo, setKeyInfo] = useState<KeyInfo>(initialKey);
  const [plainKey, setPlainKey] = useState<string | null>(null);
  // Clients that sign in need no key, so the key sits behind a disclosure
  // unless the account already has one.
  const [keyOpen, setKeyOpen] = useState(initialKey.masked !== null);
  const keyDetails = useRef<HTMLDetailsElement>(null);
  const [connected, setConnected] = useState(activated);
  const [detected, setDetected] = useState<ActivationCallSummary | null>(null);
  const [live, setLive] = useState<Live>({ kind: "waiting", checkedAt: null });
  const [checking, setChecking] = useState(false);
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
    }
  }, []);

  useEffect(() => {
    if (connected) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const loop = async () => {
      // A tab nobody is looking at does not need the answer yet.
      const result = document.visibilityState === "hidden" ? "waiting" : await check();
      if (cancelled || result === "connected") return;
      timer = setTimeout(loop, result === "error" ? RETRY_MS : POLL_MS);
    };
    void loop();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [connected, check]);

  // Refresh the server-rendered agent section, meter and history once, now that
  // a run exists. The key lives in this component's state, so it survives.
  useEffect(() => {
    if (!detected) return;
    const timer = setTimeout(() => router.refresh(), REFRESH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [detected, router]);

  /** The button, unlike the poll, says that it is working. */
  async function checkNow() {
    setChecking(true);
    await check();
    if (mounted.current) setChecking(false);
  }

  function handleKey(created: CreatedKey) {
    setKeyInfo({ masked: created.masked, createdAt: created.createdAt });
    setPlainKey(created.plain);
  }

  /** A config note asked for the key: open the disclosure and bring it into view. */
  function showKey() {
    setKeyOpen(true);
    requestAnimationFrame(() => {
      const details = keyDetails.current;
      details?.querySelector("summary")?.focus({ preventScroll: true });
      details?.scrollIntoView({ block: "center" });
    });
  }

  const snippets = buildActivationSnippets({ baseUrl, apiKey: plainKey });

  if (connected) {
    return (
      <ActivationConnected
        initialClient={initialClient}
        detected={detected}
        result={result}
        runs={runs}
        rules={rules}
        keyInfo={keyInfo}
        plainKey={plainKey}
        snippets={snippets}
        onChange={handleKey}
      />
    );
  }

  // The live state sits under the prompt: pasting it is the last thing the
  // user does here, so this is where they look next.
  const liveStatus =
    live.kind === "error" ? (
      <div role="alert" className="rounded-card border border-line/60 bg-surface/60 p-4">
        <p className="text-sm font-medium text-ink">The live check paused.</p>
        <p className="mt-1 text-sm leading-relaxed text-muted">{live.message} It retries every 10 seconds.</p>
        <button
          type="button"
          className="btn-ghost mt-3 !px-4 !py-2 text-[13px]"
          onClick={() => void checkNow()}
          disabled={checking}
        >
          {checking ? "Checking…" : "Check now"}
        </button>
      </div>
    ) : (
      <div className="rounded-card border border-accent/30 bg-accent/5 p-4">
        <div className="flex items-center gap-2" role="status" aria-live="polite">
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-accent motion-safe:animate-pulse" />
          <p className="text-sm font-medium text-ink">Waiting for your agent&apos;s first start call…</p>
        </div>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          This page checks every 4 seconds while it is open. Only{" "}
          <code className="font-mono text-[12.5px] text-ink">{ACTIVATION_TOOL}</code> counts: it is the call that
          shows a task started.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn-ghost !px-4 !py-2 text-[13px]"
            onClick={() => void checkNow()}
            disabled={checking}
          >
            {checking ? "Checking…" : "Check now"}
          </button>
          <p className="meta">
            {live.checkedAt ? `Last checked ${formatTime(live.checkedAt)} UTC` : "First check running"}
          </p>
        </div>
      </div>
    );

  return (
    <section className="card p-5 sm:p-7" aria-labelledby="activation-heading">
      <div className="max-w-2xl">
        <h2 id="activation-heading" className="font-heading text-2xl tracking-tight">
          Connect your agent
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Two steps: connect a client, then paste one prompt. This panel turns over when your agent starts its first
          task. No reload.
        </p>
      </div>

      <details className="mt-4 text-sm leading-relaxed text-muted">
        <summary className="cursor-pointer text-ink">No start yet? Check your connection</summary>
        <p className="mt-2">Choose Claude, Codex or your client below. If sign-in expired or you cancelled approval, reconnect from that client and check the Tact account before allowing access. Restart the chat and check that Tact tools are enabled.</p>
        <p className="mt-2">If you see a 401 after connecting, sign in again or check the configured environment variable locally. Never paste a key into chat. <a className="link-underline text-ink" href="/docs#oauth">Review sign-in steps</a></p>
      </details>
      <ol className="mt-7 space-y-8">
        <li>
          <div className="flex items-center gap-3">
            <StepMark label="1" />
            <h3 className="font-heading text-base tracking-tight">Connect your client</h3>
          </div>
          <div className="mt-4 sm:pl-9">
            <p className="mb-3 max-w-2xl text-sm leading-relaxed text-muted">
              Claude, Claude Code and the Codex CLI can sign in without an API key. Grok Build (the app that was Cursor
              until 30 November 2026), Freebuff and raw requests use a key. Codex also accepts a key as a fallback.
            </p>
            <InstallTabs initialClient={initialClient} snippets={snippets} onNeedKey={showKey} />
            <details
              ref={keyDetails}
              open={keyOpen}
              onToggle={(event) => setKeyOpen(event.currentTarget.open)}
              className="mt-3 rounded-card border border-line/40"
            >
              <summary className="cursor-pointer px-4 py-3 text-sm text-ink">
                API key for Grok Build, Freebuff, Codex and raw requests
              </summary>
              <div className="px-4 pb-4">
                <KeyPanel variant="step" initial={keyInfo} initialPlain={plainKey} onChange={handleKey} />
              </div>
            </details>
          </div>
        </li>

        <li>
          <div className="flex items-center gap-3">
            <StepMark label="2" />
            <h3 className="font-heading text-base tracking-tight">Paste the first prompt</h3>
          </div>
          <div className="mt-4 space-y-3 sm:pl-9">
            <AgentFirstPrompt />
            {liveStatus}
          </div>
        </li>
      </ol>
    </section>
  );
}
