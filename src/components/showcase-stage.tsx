"use client";

import Link from "next/link";
import { useState } from "react";

export interface ShowcaseDirection {
  id: string;
  label: string;
  blurb: string;
  slug: string;
  palette: string;
  swatches: string[];
  heading: string;
  body: string;
}

export interface ShowcaseBrand {
  id: string;
  name: string;
  brief: string;
  mark: string;
  icon: string;
  open: string;
  directions: ShowcaseDirection[];
}

/**
 * One brief on a stage, with the art direction as the control. Changing it
 * swaps the whole page, which is the point: a direction is a different design,
 * not a different colour.
 */
export function ShowcaseStage({ brands }: { brands: ShowcaseBrand[] }) {
  const [brandId, setBrandId] = useState(brands[0].id);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const brand = brands.find((item) => item.id === brandId) ?? brands[0];
  const direction = brand.directions.find((item) => item.id === (picked[brand.id] ?? brand.open)) ?? brand.directions[0];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        <div role="tablist" aria-label="Brief" className="flex flex-wrap gap-2">
          {brands.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={item.id === brand.id}
              onClick={() => setBrandId(item.id)}
              className={`flex items-center gap-2.5 rounded-full border py-1.5 pl-1.5 pr-4 text-sm transition ${
                item.id === brand.id ? "border-ink/60 bg-elevated text-ink" : "border-line/50 text-muted hover:border-ink/40 hover:text-ink"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
              <img src={item.icon} width={28} height={28} alt="" className="h-7 w-7 rounded-full" />
              {item.name}
            </button>
          ))}
        </div>

        <div className="mt-4 overflow-hidden rounded-panel border border-line/60 bg-elevated shadow-[0_40px_80px_-40px_rgba(0,0,0,0.7)]">
          <div className="flex items-center gap-3 border-b border-line/50 px-4 py-2.5">
            <span className="flex gap-1.5" aria-hidden="true">
              <i className="h-2.5 w-2.5 rounded-full bg-line" />
              <i className="h-2.5 w-2.5 rounded-full bg-line" />
              <i className="h-2.5 w-2.5 rounded-full bg-line" />
            </span>
            <span className="min-w-0 flex-1 truncate rounded-full bg-background/70 px-3 py-1 text-center font-mono text-[11px] text-muted">
              tactmcp.com/templates/{direction.slug}
            </span>
            <Link href={`/templates/${direction.slug}`} className="shrink-0 text-xs text-ink link-underline">
              Open
            </Link>
          </div>
          <div className="relative aspect-[16/10] overflow-hidden bg-background">
            <iframe
              key={direction.slug}
              src={`/templates/${direction.slug}/html`}
              title={`${brand.name} landing page, ${direction.label} direction`}
              sandbox=""
              loading="lazy"
              // Laid out at twice the frame's width (a desktop viewport), then scaled to fit it exactly.
              style={{ width: "200%", height: "200%", transform: "scale(0.5)", transformOrigin: "0 0" }}
              className="absolute left-0 top-0 border-0"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-5">
        <div>
          <p className="text-sm text-muted">The brief</p>
          <p className="mt-1.5 text-ink">{brand.brief}</p>
        </div>

        <div>
          <p className="text-sm text-muted" id="showcase-directions">
            Art direction
          </p>
          <div role="radiogroup" aria-labelledby="showcase-directions" className="mt-2 grid grid-cols-2 gap-2">
            {brand.directions.map((item) => (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={item.id === direction.id}
                onClick={() => setPicked((current) => ({ ...current, [brand.id]: item.id }))}
                className={`rounded-control border px-3 py-2.5 text-left text-sm transition ${
                  item.id === direction.id ? "border-accent bg-accent text-accent-ink" : "border-line/50 text-ink hover:border-ink/50"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted" aria-live="polite">
            {direction.blurb}
          </p>
        </div>

        <dl className="grid gap-4 border-t border-line/40 pt-5 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted">Mark</dt>
            <dd className="flex items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
              <img src={brand.mark} width={36} height={36} alt={`${brand.name} mark from design_logo`} className="h-9 w-9 rounded-md bg-white p-1" />
              {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
              <img src={brand.icon} width={36} height={36} alt={`${brand.name} app icon`} className="h-9 w-9" />
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted">Palette</dt>
            <dd className="flex items-center gap-3">
              <span className="text-ink">{direction.palette}</span>
              <span className="flex overflow-hidden rounded-full border border-line/60" aria-hidden="true">
                {direction.swatches.map((colour, index) => (
                  <i key={`${index}-${colour}`} className="h-5 w-5" style={{ background: colour }} />
                ))}
              </span>
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted">Type</dt>
            <dd className="text-right text-ink">
              {direction.heading}
              {direction.body !== direction.heading ? <span className="text-muted"> with {direction.body}</span> : null}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
