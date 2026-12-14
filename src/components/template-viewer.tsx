"use client";

import { useState } from "react";

/** Desktop / mobile preview of a template's real HTML. */
export function TemplateViewer({ src, title }: { src: string; title: string }) {
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  return (
    <div className="overflow-hidden rounded-card border border-line/50 bg-surface/40">
      <div className="flex items-center justify-between gap-3 border-b border-line/40 py-1.5 pl-2 pr-4">
        <div role="group" aria-label="Preview size" className="flex gap-1">
          {(["desktop", "mobile"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={device === option}
              onClick={() => setDevice(option)}
              className={`min-h-10 rounded-control px-3 text-[13px] capitalize ${device === option ? "bg-elevated text-ink" : "text-muted hover:text-ink"}`}
            >
              {option}
            </button>
          ))}
        </div>
        <a href={src} target="_blank" rel="noopener" className="inline-flex min-h-10 items-center text-[13px] text-muted link-underline hover:text-ink">
          Open full page
        </a>
      </div>
      <div className="flex justify-center bg-background/60 p-3">
        <iframe
          src={src}
          title={title}
          sandbox=""
          className={`h-[72vh] min-h-[520px] rounded-control border border-line/40 bg-white transition-[width] ${device === "desktop" ? "w-full" : "w-[390px] max-w-full"}`}
        />
      </div>
    </div>
  );
}
