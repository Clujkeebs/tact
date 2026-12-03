"use client";

import type { ActivationCallSummary, ActivationSnippets } from "@/lib/activation";
import { InstallTabs } from "./install-tabs";
import { KeyPanel, type CreatedKey, type KeyInfo } from "./key-panel";

/**
 * The activated state of the dashboard's activation surface. It keeps the key
 * visible (the plaintext is held by the parent, which survives the refresh) and
 * hides the examples behind a disclosure so the dashboard stays compact.
 */
export function ActivationConnected({
  call,
  detected,
  keyInfo,
  plainKey,
  snippets,
  onChange,
}: {
  call: ActivationCallSummary | null;
  detected: boolean;
  keyInfo: KeyInfo;
  plainKey: string | null;
  snippets: ActivationSnippets;
  onChange: (key: CreatedKey) => void;
}) {
  return (
    <section className="card p-5 sm:p-7" aria-labelledby="activation-heading">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <p className="eyebrow">Activation</p>
          <h2 id="activation-heading" className="mt-2 font-heading text-2xl font-semibold tracking-tight">
            Agent connected
          </h2>
          <div role={detected ? "status" : undefined} aria-live={detected ? "polite" : undefined}>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {call ? (
                <>
                  {detected ? "First call received — " : "Last call — "}
                  <code className="font-mono text-[12.5px] text-ink">{call.tool}</code> answered in{" "}
                  {call.latency_ms}ms
                  {call.cached ? " from cache (free)" : call.billable ? " and used one call" : ""}.
                </>
              ) : (
                "Your key is ready."
              )}
            </p>
          </div>
        </div>
        <span className="rounded-full border border-line/50 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide text-muted">
          Connected
        </span>
      </div>

      <div className="mt-6">
        <h3 className="font-heading text-base font-semibold tracking-tight">Your key</h3>
        <div className="mt-3">
          <KeyPanel variant="step" initial={keyInfo} initialPlain={plainKey} onChange={onChange} />
        </div>
      </div>

      <details className="mt-5 rounded-xl border border-line/40">
        <summary className="cursor-pointer px-4 py-3 text-sm text-ink">MCP and curl examples</summary>
        <div className="px-4 pb-4">
          <InstallTabs snippets={snippets} />
        </div>
      </details>
    </section>
  );
}
