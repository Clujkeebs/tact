"use client";

import { useEffect, useState } from "react";
import { formatTime } from "@/lib/format";
import { assessReadiness } from "@/lib/status-readiness";

interface HealthFeatures {
  claude?: boolean;
  stripe?: boolean;
  demo?: boolean;
  mcp?: boolean;
}

interface HealthBody {
  ok?: boolean;
  name?: string;
  version?: string;
  app_url?: string;
  storage?: string;
  local_store_allowed?: boolean;
  auth?: string;
  features?: HealthFeatures;
  warnings?: unknown;
  timestamp?: string;
}

type PanelState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; status: number; body: HealthBody };

function configured(value: boolean | undefined): string {
  return value ? "Configured" : "Not configured";
}

export function StatusPanel() {
  const [state, setState] = useState<PanelState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/health", { cache: "no-store", headers: { accept: "application/json" } })
      .then(async (response) => {
        const payload: unknown = await response.json();
        if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
          throw new Error("The health endpoint returned an unexpected payload.");
        }
        if (!cancelled) setState({ kind: "ready", status: response.status, body: payload as HealthBody });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState({
            kind: "error",
            message: error instanceof Error ? error.message : "The health endpoint could not be reached.",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  function retry() {
    setState({ kind: "loading" });
    setAttempt((value) => value + 1);
  }

  if (state.kind === "loading") {
    return (
      <div className="card p-6 sm:p-8" role="status" aria-live="polite">
        <p className="font-heading text-lg">Checking the live health contract…</p>
        <p className="mt-2 text-sm text-muted">Reading /api/health. No secrets are displayed.</p>
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="card border-line/60 p-6 sm:p-8" role="alert">
        <p className="font-heading text-lg">The status endpoint did not answer.</p>
        <p className="mt-2 text-sm text-muted">{state.message}</p>
        <button type="button" className="btn-ghost mt-5" onClick={retry}>
          Try again
        </button>
      </div>
    );
  }

  const { body, status } = state;
  // Dev is healthy with the JSON store and dev auth, but production is not
  // configured until the required services below are real. Access-code mode is
  // a working private preview, not a substitute for those services.
  const { operational, originReady, databaseReady, authReady, warnings } = assessReadiness(body);
  const preview = body.auth === "access" && body.ok === true;

  const services = [
    { label: "API", value: body.name ? `${body.name} ${body.version ?? ""}`.trim() : "Unknown" },
    {
      label: "Storage",
      value: body.storage === "local" ? "local (persistent disk)" : (body.storage ?? "unknown"),
    },
    {
      label: "Auth",
      value:
        body.auth === "access"
          ? "access code (private preview)"
          : body.auth === "password"
            ? "email and password"
            : (body.auth ?? "unknown"),
    },
    { label: "Billing", value: configured(body.features?.stripe) },
    { label: "Claude", value: configured(body.features?.claude) },
    { label: "MCP", value: configured(body.features?.mcp) },
    { label: "Public demo", value: configured(body.features?.demo) },
    {
      label: "Analytics",
      value:
        body.storage === "supabase" || body.storage === "postgres"
          ? "first-party, consent-gated"
          : "first-party, local store only",
    },
    { label: "Public origin", value: body.app_url ?? "unknown" },
  ];

  const requirements: { title: string; state: "ready" | "needed" | "manual"; detail: string }[] = [
    {
      title: "Production database",
      state: databaseReady ? "ready" : "needed",
      detail:
        "Set DATABASE_URL to a Postgres database (npm run db:migrate applies the schema; Vercel builds run it), or set the three Supabase keys and execute npm run db:print in the Supabase SQL editor.",
    },
    {
      title: "Sign-in",
      state: authReady ? "ready" : "needed",
      detail:
        "Postgres deployments use email and password. On Supabase, add {{ .Token }} to the Magic Link template, connect SMTP, and test a real one-time code; dev sign-in is for local work only.",
    },
    {
      title: "HTTPS origin",
      state: originReady ? "ready" : "needed",
      detail:
        "NEXT_PUBLIC_APP_URL points at an HTTPS origin. A preview hostname is not your production domain; set it to the real domain before the final build.",
    },
    {
      title: "Hosting and domain",
      state: "manual",
      detail:
        "Deploy the committed build to a Node host, point the domain's DNS at it, then set NEXT_PUBLIC_APP_URL to that domain and rebuild. This page cannot verify DNS.",
    },
    {
      title: "Billing (optional)",
      state: body.features?.stripe ? "ready" : "needed",
      detail: "Set STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_PRO and STRIPE_PRICE_BUILDER to charge.",
    },
    {
      title: "Claude (optional)",
      state: body.features?.claude ? "ready" : "needed",
      detail: "Set ANTHROPIC_API_KEY and the exact ANTHROPIC_MODEL to run optimize_copy live.",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="card p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-2xl">
            <p className="eyebrow">Overall</p>
            <p className="mt-2 font-heading text-3xl tracking-tight">
              {operational ? "Services ready" : preview ? "Private preview running" : "Needs configuration"}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {operational
                ? "Health is green and the required services are configured. Hosting and DNS remain a manual check below."
                : preview
                  ? "The site and API are serving behind the shared access code. Production database and email sign-in are still unconfigured; the checks below are the production blockers."
                  : "The app is serving, but a required setting is missing. The setup checks below are the exact blockers."}
            </p>
          </div>
          <div className="text-right">
            <p className="font-mono text-[11px] uppercase tracking-wide text-muted">Health response</p>
            <p className="mt-1 font-heading text-2xl tabular-nums">{status}</p>
            <button type="button" className="btn-ghost mt-3 !px-4 !py-2 text-[13px]" onClick={retry}>
              Refresh
            </button>
          </div>
        </div>
        {body.timestamp ? (
          <p className="mt-5 font-mono text-[10.5px] uppercase tracking-wide text-muted">
            Checked {formatTime(body.timestamp)} UTC · {warnings.length} warning
            {warnings.length === 1 ? "" : "s"}
          </p>
        ) : null}
      </div>

      <div className="card p-6 sm:p-8">
        <h2 className="font-heading text-xl tracking-tight">Services</h2>
        <dl className="mt-4 divide-y divide-line/30">
          {services.map((service) => (
            <div key={service.label} className="grid gap-1 py-3 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4">
              <dt className="font-mono text-[11px] uppercase tracking-wide text-muted">{service.label}</dt>
              <dd className="break-words text-sm text-ink">{service.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {warnings.length > 0 ? (
        <div className="card border-line/60 p-6 sm:p-8" role="alert">
          <h2 className="font-heading text-xl tracking-tight">Warnings</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted marker:text-accent">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="card p-6 sm:p-8">
        <h2 className="font-heading text-xl tracking-tight">What this deployment still needs</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Required items block production; optional items only block the feature they name. Analytics is first-party
          and consent-gated, so it needs no third-party key.
        </p>
        <ul className="mt-5 space-y-4">
          {requirements.map((requirement) => (
            <li key={requirement.title} className="border-t border-line/30 pt-4 first:border-t-0 first:pt-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium text-ink">{requirement.title}</p>
                <span className="rounded-full border border-line/50 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted">
                  {requirement.state === "ready" ? "Ready" : requirement.state === "manual" ? "Manual" : "Needed"}
                </span>
              </div>
              <p className="mt-1 text-sm leading-relaxed text-muted">{requirement.detail}</p>
            </li>
          ))}
        </ul>
        <p className="mt-4 rounded-card border border-line/40 bg-surface/60 p-4 text-sm leading-relaxed text-muted">
          Also set <code className="font-mono text-[12px] text-ink">AUTH_SECRET</code> and{" "}
          <code className="font-mono text-[12px] text-ink">API_KEY_PEPPER</code> in the host environment. A missing or
          short AUTH_SECRET appears in the warnings above; the pepper falls back to AUTH_SECRET if omitted.
        </p>
        <p className="mt-6 text-sm text-muted">
          Machine-readable health:{" "}
          <a href="/api/health" className="text-ink link-underline">
            /api/health
          </a>
          . Setup sequence:{" "}
          <a href="/docs" className="text-ink link-underline">
            docs
          </a>
          .
        </p>
      </div>
    </div>
  );
}
