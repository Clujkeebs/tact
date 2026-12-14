"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { contrastWarnings } from "@/lib/projects/contrast";
import { newAgentActivity, setPath, withPending } from "@/lib/projects/sync";
import { directionOf, renderPage } from "@/lib/templates/render";
import { DIRECTION_IDS, IMAGE_SLOTS, LOOK_VARIANTS, SECTION_IDS, type ImageSlot, type PageDoc, type PageImage, type SectionId } from "@/lib/templates/types";
import { CopyButton } from "./copy-button";

/**
 * Tact Studio: the person edits here while their agent edits the same project
 * over MCP. Local edits apply instantly and are sent as small patches; the
 * page polls for newer versions and folds in the agent's changes, keeping any
 * local edits that are still waiting to save on top.
 */

interface Activity {
  at: string;
  by: "user" | "agent";
  summary: string;
}

export interface StudioProject {
  id: string;
  name: string;
  version: number;
  doc: PageDoc;
  activity: Activity[];
  template: string | null;
  source_url: string | null;
}

type SetMap = Record<string, unknown>;
type Tab = "content" | "style" | "sections";

const FIELD =
  "mt-1 w-full rounded-control border border-line/50 bg-background/60 px-2.5 py-2 text-sm text-ink outline-none focus:border-accent";

const TEXT_FIELDS: { path: string; label: string; long?: boolean }[] = [
  { path: "brand.name", label: "Brand name" },
  { path: "brand.tagline", label: "Tagline" },
  { path: "content.eyebrow", label: "Eyebrow" },
  { path: "content.headline", label: "Headline", long: true },
  { path: "content.subhead", label: "Subhead", long: true },
  { path: "content.cta", label: "Primary button" },
  { path: "content.ctaSecondary", label: "Secondary button" },
  { path: "content.reassurance", label: "Reassurance line" },
  { path: "content.closing", label: "Closing headline", long: true },
];

const ROLE_FIELDS = ["background", "surface", "text", "textMuted", "accent", "accentText", "secondary", "border"] as const;
const MOODS = ["technical, precise, modern", "warm, friendly, calm", "luxury, editorial, premium", "bold, vivid, confident", "minimal, clean, calm", "playful, bright, modern"];

function get(doc: PageDoc, path: string): string {
  return String(path.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown>)?.[key], doc) ?? "");
}

/**
 * Relative time against a clock the client owns. `now` is null until mount, so
 * the server and the first client render print the same thing and hydration
 * cannot fail on a second ticking over.
 */
function timeAgo(at: string, now: number | null): string {
  if (now === null) return "";
  const seconds = Math.max(0, Math.round((now - Date.parse(at)) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  return `${Math.round(seconds / 3600)}h ago`;
}

const IMAGE_URL = /^(https:\/\/[^\s"'<>]+|\/[^\s"'<>]*)$/;

/** One photograph slot: a link, its alt text and the prompt that would generate it. */
function ImageField({ slot, image, onChange }: { slot: ImageSlot; image: PageImage | undefined; onChange: (image: PageImage) => void }) {
  const [src, setSrc] = useState(image?.src ?? "");
  const [seen, setSeen] = useState(image?.src ?? "");
  const [alt, setAlt] = useState(image?.alt ?? "");
  const [seenAlt, setSeenAlt] = useState((image?.alt ?? "").trim());
  const [copied, setCopied] = useState(false);
  if ((image?.alt ?? "").trim() !== seenAlt) {
    setSeenAlt((image?.alt ?? "").trim());
    setAlt(image?.alt ?? "");
  }
  // Follow the agent's edits without fighting the person typing.
  if ((image?.src ?? "") !== seen) {
    setSeen(image?.src ?? "");
    setSrc(image?.src ?? "");
  }
  const invalid = src.trim() !== "" && !IMAGE_URL.test(src.trim());
  const base: PageImage = { alt: image?.alt || `${slot} photograph`, ...(image?.prompt ? { prompt: image.prompt } : {}), ...(image?.credit ? { credit: image.credit } : {}) };
  return (
    <div className="mt-2 rounded-control border border-line/30 p-2">
      <label className="block">
        <span className="text-xs capitalize text-muted">{slot} image link</span>
        <input
          value={src}
          spellCheck={false}
          placeholder="https://…"
          aria-invalid={invalid}
          onChange={(e) => {
            const value = e.target.value;
            setSrc(value);
            const trimmed = value.trim();
            if (trimmed === "" || IMAGE_URL.test(trimmed)) {
              setSeen(trimmed);
              onChange(trimmed ? { ...base, src: trimmed } : base);
            }
          }}
          className={FIELD}
        />
      </label>
      {invalid ? <p className="mt-1 text-xs text-danger">Use an https link.</p> : null}
      <label className="mt-2 block">
        <span className="text-xs text-muted">Describe it for screen readers</span>
        <input
          value={alt}
          maxLength={200}
          onChange={(e) => {
            setAlt(e.target.value);
            const trimmed = e.target.value.trim();
            if (trimmed) {
              setSeenAlt(trimmed);
              onChange({ ...base, ...(image?.src ? { src: image.src } : {}), alt: trimmed });
            }
          }}
          className={FIELD}
        />
      </label>
      {image?.prompt ? (
        <button
          type="button"
          className="mt-2 text-xs text-muted underline underline-offset-2 hover:text-ink"
          onClick={() => {
            void navigator.clipboard.writeText(image.prompt ?? "").then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}
        >
          {copied ? "Prompt copied" : "Copy the image prompt"}
        </button>
      ) : null}
    </div>
  );
}

export function StudioEditor({ initial, mcpUrl }: { initial: StudioProject; mcpUrl: string }) {
  const [doc, setDoc] = useState(initial.doc);
  const [version, setVersion] = useState(initial.version);
  const [activity, setActivity] = useState(initial.activity);
  const [tab, setTab] = useState<Tab>("content");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [status, setStatus] = useState<"saved" | "saving" | "error">("saved");
  const [notice, setNotice] = useState<string | null>(null);
  const [mood, setMood] = useState(MOODS[0]);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const first = setTimeout(update, 0);
    const tick = setInterval(update, 15_000);
    return () => {
      clearTimeout(first);
      clearInterval(tick);
    };
  }, []);
  // Which ranked look for this mood the page shows; 0 is the best match.
  const [look, setLook] = useState(0);
  const [audit, setAudit] = useState<{ grade: string; score: number; top: string[] } | null>(null);
  const pending = useRef<SetMap>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);
  const versionRef = useRef(version);
  useEffect(() => {
    versionRef.current = version;
  }, [version]);

  const html = useMemo(() => renderPage(doc), [doc]);
  const warnings = useMemo(() => contrastWarnings(doc), [doc]);

  const seenAt = useRef(initial.activity[0]?.at);

  const accept = useCallback((project: StudioProject) => {
    setVersion(project.version);
    setActivity(project.activity);
    setDoc(withPending(project.doc, pending.current));
    const fresh = newAgentActivity(project.activity, seenAt.current);
    seenAt.current = project.activity[0]?.at ?? seenAt.current;
    if (fresh.length > 0) {
      setNotice(`Your agent: ${fresh[0].summary}${fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ""}`);
      setTimeout(() => setNotice(null), 6000);
    }
  }, []);

  const send = useCallback(
    async (patch: Record<string, unknown>) => {
      inFlight.current = true;
      setStatus("saving");
      try {
        const response = await fetch(`/api/projects/${initial.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        const payload = (await response.json()) as { project?: StudioProject; error?: { message?: string } };
        if (!response.ok || !payload.project) {
          setStatus("error");
          setNotice(payload.error?.message ?? "Could not save that change.");
          return;
        }
        accept(payload.project);
        // Typing that arrived during this save is still waiting for its own.
        setStatus(Object.keys(pending.current).length > 0 ? "saving" : "saved");
      } catch {
        setStatus("error");
      } finally {
        inFlight.current = false;
      }
    },
    [accept, initial.id],
  );

  const flush = useCallback(() => {
    const set = pending.current;
    if (Object.keys(set).length === 0) return;
    pending.current = {};
    void send({ set, summary: `Edited ${Object.keys(set).map((path) => path.split(".").pop()).join(", ")}` });
  }, [send]);

  const edit = useCallback(
    (path: string, value: unknown) => {
      setDoc((current) => setPath(current, path, value));
      pending.current[path] = value;
      setStatus("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 600);
    },
    [flush],
  );

  // Poll for the agent's edits.
  useEffect(() => {
    const id = setInterval(async () => {
      if (document.hidden || inFlight.current || Object.keys(pending.current).length > 0) return;
      try {
        const response = await fetch(`/api/projects/${initial.id}?since=${versionRef.current}`, { cache: "no-store" });
        const payload = (await response.json()) as { unchanged?: boolean; project?: StudioProject };
        if (payload.project) accept(payload.project);
      } catch {
        // Offline for a moment; the next tick retries.
      }
    }, 2500);
    return () => clearInterval(id);
  }, [accept, initial.id]);

  function moveSection(index: number, delta: number) {
    const next = [...doc.sections];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    edit("sections", next);
  }

  async function runAudit() {
    setAudit(null);
    const response = await fetch("/api/demo/audit_page", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ html, goal: "signup" }),
    });
    const payload = (await response.json()) as { data?: { grade: string; scores: { overall: number }; findings: { title: string; severity: string }[] }; error?: { message?: string } };
    if (!payload.data) {
      setNotice(payload.error?.message ?? "The audit is unavailable right now.");
      return;
    }
    setAudit({
      grade: payload.data.grade,
      score: Math.round(payload.data.scores.overall),
      top: payload.data.findings.filter((f) => f.severity !== "low").slice(0, 3).map((f) => f.title),
    });
  }

  function exportHtml() {
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${doc.brand.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "page"}.html`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const agentPrompt = `Work on my Tact Studio project ${initial.id} with me. Call get_project first, then make changes with update_project (small patches, each with a one-line summary) — I'm watching the live preview and may edit at the same time, so re-read with get_project before big changes. Don't invent testimonials or numbers. When we're done, export_project gives the HTML.`;
  const unused = SECTION_IDS.filter((id) => !doc.sections.includes(id));

  return (
    <div className="grid min-h-[calc(100vh-4rem)] gap-0 lg:grid-cols-[320px_minmax(0,1fr)_300px]">
      {/* Editor */}
      <aside className="border-b border-line/40 p-4 lg:max-h-[calc(100vh-4rem)] lg:overflow-y-auto lg:border-b-0 lg:border-r">
        <div role="tablist" aria-label="Editor" className="grid grid-cols-3 gap-1 rounded-control border border-line/40 p-1">
          {(["content", "style", "sections"] as const).map((option) => (
            <button
              key={option}
              type="button"
              role="tab"
              aria-selected={tab === option}
              onClick={() => setTab(option)}
              className={`rounded-control px-2 py-1.5 text-xs capitalize ${tab === option ? "bg-elevated text-ink" : "text-muted hover:text-ink"}`}
            >
              {option}
              {option === "style" && warnings.length > 0 ? <span className="ml-1 text-warning"><span aria-hidden="true">●</span><span className="sr-only"> ({warnings.length} contrast warning{warnings.length > 1 ? "s" : ""})</span></span> : null}
            </button>
          ))}
        </div>

        {tab === "content" ? (
          <div className="mt-4 space-y-3">
            {TEXT_FIELDS.map((field) => (
              <label key={field.path} className="block">
                <span className="eyebrow">{field.label}</span>
                {field.long ? (
                  <textarea rows={2} value={get(doc, field.path)} onChange={(e) => edit(field.path, e.target.value)} className={FIELD} />
                ) : (
                  <input value={get(doc, field.path)} onChange={(e) => edit(field.path, e.target.value)} className={FIELD} />
                )}
              </label>
            ))}
            <div>
              <p className="eyebrow">Photographs</p>
              <p className="mt-1 text-xs text-muted">Paste an https image link, or hand the prompt to an image model. Your agent can set these too.</p>
              {IMAGE_SLOTS.map((slot) => (
                <ImageField key={slot} slot={slot} image={doc.images?.[slot]} onChange={(image) => edit(`images.${slot}`, image)} />
              ))}
            </div>
            <div>
              <p className="eyebrow">Features</p>
              {doc.content.features.map((feature, index) => (
                <div key={index} className="mt-2 rounded-control border border-line/30 p-2">
                  <input
                    aria-label={`Feature ${index + 1} title`}
                    value={feature.title}
                    onChange={(e) => edit("content.features", doc.content.features.map((f, i) => (i === index ? { ...f, title: e.target.value } : f)))}
                    className={FIELD}
                  />
                  <textarea
                    aria-label={`Feature ${index + 1} description`}
                    rows={2}
                    value={feature.body}
                    onChange={(e) => edit("content.features", doc.content.features.map((f, i) => (i === index ? { ...f, body: e.target.value } : f)))}
                    className={FIELD}
                  />
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {tab === "style" ? (
          <div className="mt-4 space-y-4">
            <div>
              <p className="eyebrow">Restyle from a mood</p>
              <select
                value={mood}
                onChange={(e) => {
                  setMood(e.target.value);
                  setLook(0);
                }}
                className={FIELD}
              >
                {MOODS.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(["light", "dark"] as const).map((scheme) => (
                  <button
                    key={scheme}
                    type="button"
                    onClick={() => {
                      setLook(0);
                      void send({ restyle: { mood, scheme }, summary: `Restyled as ${mood} (${scheme})` });
                    }}
                    className="btn-ghost !min-h-0 !px-2 !py-2 text-xs capitalize"
                  >
                    {scheme}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = (look + 1) % LOOK_VARIANTS;
                  setLook(next);
                  void send({
                    restyle: { mood, scheme: doc.style.scheme, variant: next },
                    summary: `Look ${next + 1} for ${mood}`,
                  });
                }}
                className="btn-primary mt-2 w-full !min-h-0 !py-2 text-xs"
              >
                Next look <span className="font-mono opacity-70">{look + 1}/{LOOK_VARIANTS}</span>
              </button>
              <p className="mt-1 text-[11px] text-muted">
                Re-picks palette and fonts with the pick_colors and pick_fonts engines. Next look keeps your words and tries the next ranked pairing and palette.
              </p>
            </div>
            <div>
              <p className="eyebrow">Colours</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {ROLE_FIELDS.map((role) => (
                  <label key={role} className="flex items-center gap-2 rounded-control border border-line/30 px-2 py-1.5 text-xs text-muted">
                    <input type="color" value={doc.style.roles[role]} onChange={(e) => edit(`style.roles.${role}`, e.target.value.toUpperCase())} className="h-6 w-6 cursor-pointer border-0 bg-transparent p-0" />
                    {role}
                  </label>
                ))}
              </div>
            </div>
            <label className="block">
              <span className="eyebrow">Art direction</span>
              <select value={directionOf(doc)} onChange={(e) => edit("style.direction", e.target.value)} className={FIELD}>
                {DIRECTION_IDS.map((id) => (
                  <option key={id} value={id}>
                    {id.charAt(0).toUpperCase() + id.slice(1)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="eyebrow">Corners</span>
              <select value={doc.style.radius} onChange={(e) => edit("style.radius", e.target.value)} className={FIELD}>
                <option value="sharp">Sharp</option>
                <option value="soft">Soft</option>
                <option value="round">Round</option>
              </select>
            </label>
            <p className="text-xs text-muted">
              {doc.style.paletteName} · {doc.style.fonts.heading} / {doc.style.fonts.body}
            </p>
            {warnings.length > 0 ? (
              <ul className="space-y-1 rounded-control border border-warning/40 bg-warning/10 p-2 text-xs text-ink">
                {warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {tab === "sections" ? (
          <div className="mt-4">
            <ol className="space-y-1.5">
              {doc.sections.map((section, index) => (
                <li key={`${section}-${index}`} className="flex items-center justify-between gap-2 rounded-control border border-line/30 px-2.5 py-1.5 text-sm">
                  <span className="font-mono text-[12px]">{section.replace(/_/g, " ")}</span>
                  <span className="flex gap-1">
                    <button type="button" aria-label={`Move ${section} up`} onClick={() => moveSection(index, -1)} className="px-1.5 text-muted hover:text-ink">↑</button>
                    <button type="button" aria-label={`Move ${section} down`} onClick={() => moveSection(index, 1)} className="px-1.5 text-muted hover:text-ink">↓</button>
                    <button
                      type="button"
                      aria-label={`Remove ${section}`}
                      disabled={doc.sections.length <= 1}
                      onClick={() => edit("sections", doc.sections.filter((_, i) => i !== index))}
                      className="px-1.5 text-muted hover:text-danger disabled:opacity-40"
                    >
                      ×
                    </button>
                  </span>
                </li>
              ))}
            </ol>
            {unused.length > 0 ? (
              <label className="mt-4 block">
                <span className="eyebrow">Add a section</span>
                <select
                  value=""
                  onChange={(e) => {
                    if (!e.target.value) return;
                    const footer = doc.sections.indexOf("footer");
                    const next = [...doc.sections];
                    next.splice(footer === -1 ? next.length : footer, 0, e.target.value as SectionId);
                    edit("sections", next);
                  }}
                  className={FIELD}
                >
                  <option value="">Choose…</option>
                  {unused.map((id) => (
                    <option key={id} value={id}>
                      {id.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        ) : null}
      </aside>

      {/* Preview */}
      <section className="flex min-w-0 flex-col" aria-label="Live preview">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/40 px-4 py-2">
          <div role="group" aria-label="Preview size" className="flex gap-1">
            {(["desktop", "mobile"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={device === option}
                onClick={() => setDevice(option)}
                className={`rounded-control px-2.5 py-1 text-xs capitalize ${device === option ? "bg-elevated text-ink" : "text-muted hover:text-ink"}`}
              >
                {option}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <span className={`font-mono text-[10.5px] uppercase tracking-wide ${status === "error" ? "text-danger" : "text-muted"}`} aria-live="polite">
              {status === "saving" ? "Saving…" : status === "error" ? "Not saved" : `Saved · v${version}`}
            </span>
            <button type="button" onClick={() => void runAudit()} className="btn-ghost !min-h-0 !px-3 !py-1.5 text-xs">
              Audit this page
            </button>
            <button type="button" onClick={exportHtml} className="btn-primary !min-h-0 !px-3 !py-1.5 text-xs">
              Export HTML
            </button>
          </div>
        </div>
        {notice ? (
          <p role="status" className="border-b border-accent/30 bg-accent/10 px-4 py-2 text-sm text-ink">
            {notice}
          </p>
        ) : null}
        {audit ? (
          <p className="border-b border-line/30 px-4 py-2 text-sm text-muted">
            <span className="font-medium text-ink">
              audit_page: {audit.grade} · {audit.score}/100
            </span>
            {audit.top.length ? ` — fix next: ${audit.top.join("; ")}` : " — nothing serious to fix."}
          </p>
        ) : null}
        <div className="flex flex-1 justify-center bg-background/60 p-3">
          <iframe
            title="Live preview"
            srcDoc={html}
            sandbox=""
            className={`h-full min-h-[70vh] rounded-control border border-line/40 bg-white ${device === "desktop" ? "w-full" : "w-[390px] max-w-full"}`}
          />
        </div>
      </section>

      {/* Agent */}
      <aside className="border-t border-line/40 p-4 lg:max-h-[calc(100vh-4rem)] lg:overflow-y-auto lg:border-l lg:border-t-0">
        <p className="eyebrow">Work with your agent</p>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          Connect Tact over MCP ({mcpUrl}) and paste this into Claude Code, Cursor or any MCP client. Its edits appear here live.
        </p>
        <div className="mt-3">
          <CopyButton value={agentPrompt} label="Copy prompt for my agent" />
        </div>
        <p className="mt-3 font-mono text-[10.5px] text-muted">project {initial.id}</p>

        <p className="eyebrow mt-6">Activity</p>
        <ol className="mt-2 space-y-2">
          {activity.map((item, index) => (
            <li key={`${item.at}-${index}`} className="rounded-control border border-line/30 px-2.5 py-2 text-xs">
              <span className={`mr-1.5 rounded-full px-1.5 py-0.5 font-mono text-[9.5px] uppercase ${item.by === "agent" ? "bg-accent text-accent-ink" : "border border-line/50 text-muted"}`}>
                {item.by === "agent" ? "agent" : "you"}
              </span>
              <span className="text-ink">{item.summary}</span>
              <time dateTime={item.at} className="mt-1 block min-h-[15px] font-mono text-[10px] text-muted">
                {timeAgo(item.at, now)}
              </time>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}
