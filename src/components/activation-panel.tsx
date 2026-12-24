"use client";

import type { InstallClient } from "@/lib/install-client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ACTIVATION_TOOL,
  FIRST_PROMPT,
  FIRST_TASK_PLACEHOLDER,
  buildActivationSnippets,
  parseActivationSnapshot,
  type ActivationCallSummary,
} from "@/lib/activation";
import { formatTime } from "@/lib/format";
import { ActivationConnected, StepMark } from "./activation-connected";
import { AgentFirstPrompt, AgentPrompt } from "./agent-first-prompt";
import { InstallTabs } from "./install-tabs";
import { KeyPanel, type CreatedKey, type KeyInfo } from "./key-panel";

/**
 * The first prompt with a small real task in place of the placeholder, so the
 * paste works as it is, in a chat app as well as in a project. The answer is
 * the user's first rule.
 */
export const READY_FIRST_PROMPT = FIRST_PROMPT.replace(
  FIRST_TASK_PLACEHOLDER,
  "ask me for one thing you should always or never do, then save my answer with Tact",
);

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
 * started a task through Tact it shows the three steps that get it there:
 * connect a client, paste the first prompt, see the first call arrive. The
 * proof is the first completed `start` call, which needs no key when the
 * client signs in, so the live check runs from the moment the page opens.
 * After it, the panel becomes the connected card with what to do next.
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
  result?: ReturnType<typeof import("@/lib/agent/run").latestRunReceipt>;
  /** How many rules the account has stated. Marks "state a rule" done. */
  rules: number;
}) {
  const router = useRouter();
  const [keyInfo, setKeyInfo] = useState<KeyInfo>(initialKey);
  const [plainKey, setPlainKey] = useState<string | null>(null);
  // Clients that sign in need no key, so the key sits behind a disclosure
  // unless the account already has one.
  const [keyOpen, setKeyOpen] = useState(initialKey.masked !== null);
  // A new key starts covered on screen, here and inside the snippets that carry it.
  const [keyShown, setKeyShown] = useState(false);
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
    setKeyShown(false);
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
        keyShown={keyShown}
        onKeyShownChange={setKeyShown}
      />
    );
  }

  const checkButton = (
    <button
      type="button"
      className="btn-ghost !min-h-10 !px-4 !py-2 text-[13px]"
      onClick={() => void checkNow()}
      disabled={checking}
    >
      {checking ? "Checking…" : "Check now"}
    </button>
  );

  // The proof is its own step: pasting the prompt is the last thing the user
  // does here, so this is where they look next.
  const liveStatus =
    live.kind === "error" ? (
      <div role="alert" className="rounded-card border border-warning/50 bg-surface/60 p-4">
        <p className="text-sm font-medium text-ink">The live check paused.</p>
        <p className="mt-1 text-sm leading-relaxed text-muted">{live.message} It retries every 10 seconds.</p>
        <div className="mt-3">{checkButton}</div>
      </div>
    ) : (
      <div className="rounded-card border border-accent/30 bg-accent/5 p-4">
        <div className="flex items-center gap-2" role="status" aria-live="polite">
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-accent" />
          <p className="text-sm font-medium text-ink">Waiting for your agent&apos;s first start call…</p>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          This page checks every 4 seconds while it is open. Only{" "}
          <code className="font-mono text-[12.5px] text-ink">{ACTIVATION_TOOL}</code> counts: it is the call that
          shows a task started.
        </p>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          When it arrives, this panel shows the call and your first run is listed below. No reload.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {checkButton}
          <p className="meta">
            {live.checkedAt ? `Last checked ${formatTime(live.checkedAt)} UTC` : "First check running"}
          </p>
        </div>
      </div>
    );

  const stepHeading = "font-heading text-lg tracking-tight";

  return (
    <section id="connect" className="card scroll-mt-24 p-5 sm:p-7" aria-labelledby="activation-heading">
      <div className="max-w-2xl">
        <h2 id="activation-heading" className="font-heading text-2xl tracking-tight">
          Connect your agent
        </h2>
        <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted">
          Add Tact to the AI app you already use, paste one prompt, then watch the first call arrive on this page.
        </p>
        <a href="/go?client=chatgpt" className="link-underline inline-flex min-h-11 items-center text-sm text-accent">
          Using ChatGPT or a chat without custom MCP?
        </a>
      </div>

      {/* Side by side on a wide screen, so the proof is in view while the client is being connected. */}
      <ol className="mt-7 grid gap-x-10 gap-y-9 lg:grid-cols-12 lg:grid-rows-[auto_1fr]">
        <li className="min-w-0 lg:col-span-7 lg:row-span-2">
          <div className="flex items-center gap-3">
            <StepMark label="1" />
            <h3 className={stepHeading}>Connect your client</h3>
          </div>
          <div className="mt-4">
            <p className="mb-3 max-w-prose text-sm leading-relaxed text-muted">
              Claude, Claude Code, Cursor (Grok Build), VS Code and the Codex CLI sign in, so they need no API key. Freebuff and
              raw requests send a key.
            </p>
            <InstallTabs
              initialClient={initialClient}
              snippets={snippets}
              onNeedKey={showKey}
              secret={plainKey}
              secretShown={keyShown}
            />
            <details
              ref={keyDetails}
              open={keyOpen}
              onToggle={(event) => setKeyOpen(event.currentTarget.open)}
              className="mt-3 rounded-card border border-line/40"
            >
              <summary className="cursor-pointer px-4 py-2.5 text-sm text-ink">
                API key for Freebuff, raw requests and other apps without sign-in
              </summary>
              <div className="px-4 pb-4 pt-1">
                <KeyPanel
                  variant="step"
                  initial={keyInfo}
                  initialPlain={plainKey}
                  onChange={handleKey}
                  shown={keyShown}
                  onShownChange={setKeyShown}
                />
              </div>
            </details>
          </div>
        </li>

        <li className="min-w-0 lg:col-span-5">
          <div className="flex items-center gap-3">
            <StepMark label="2" />
            <h3 className={stepHeading}>Paste the first prompt</h3>
          </div>
          <div className="mt-4">
            <AgentPrompt
              label="First prompt"
              text={READY_FIRST_PROMPT}
              note="Paste it as it is. Your agent asks you for one rule and saves it."
            />
            <details className="mt-2 text-sm leading-relaxed text-muted">
              <summary className="cursor-pointer py-2.5 text-ink">Use my own task instead</summary>
              <AgentFirstPrompt className="mt-1" label="With your own task" />
            </details>
          </div>
        </li>

        <li className="min-w-0 lg:col-span-5">
          <div className="flex items-center gap-3">
            <StepMark label="3" />
            <h3 className={stepHeading}>See the first call arrive</h3>
          </div>
          <div className="mt-4">
            {liveStatus}
            <details className="mt-2 text-sm leading-relaxed text-muted">
              <summary className="cursor-pointer py-2.5 text-ink">No start yet? Check your connection</summary>
              <ul className="list-disc space-y-2 pb-2 pl-5 marker:text-line">
                <li>Check that Tact is turned on in the chat&apos;s tools menu, then start a new chat.</li>
                <li>
                  If sign-in expired or you cancelled the approval, connect again from your client. Check it is this
                  Tact account before you allow access.
                </li>
                <li>
                  A 401 means the client is not signed in, or the key variable is not set where the client runs.
                  Never paste a key into a chat.
                </li>
              </ul>
              <a className="link-underline inline-flex min-h-10 items-center text-ink" href="/docs#oauth">
                Review sign-in steps
              </a>
            </details>
          </div>
        </li>
      </ol>
    </section>
  );
}
