import Link from "next/link";
import { buildTemplate } from "@/lib/templates/catalog";
import type { LibraryEntry } from "@/lib/templates/library";
import { logoFile } from "@/lib/templates/render";

/**
 * A library card with a live, scaled-down render of the real template. The
 * iframe loads lazily, runs no script (the HTML route forbids it) and ignores
 * pointer events, so the whole card is one link.
 */
export function TemplateCard({ entry }: { entry: LibraryEntry }) {
  const doc = buildTemplate(entry);
  const logo = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(logoFile(doc))}`;
  return (
    <Link href={`/templates/${entry.slug}`} className="group block overflow-hidden rounded-card border border-line/50 bg-surface/60 transition hover:border-ink/40">
      <div className="relative aspect-[16/10] overflow-hidden border-b border-line/40 bg-background">
        <iframe
          src={`/templates/${entry.slug}/html`}
          title={`Preview of ${entry.title}`}
          loading="lazy"
          tabIndex={-1}
          aria-hidden="true"
          sandbox=""
          // 400% of the card, scaled to 25%: the page lays out at four times
          // the card's width (a desktop viewport) and always fits it exactly.
          className="pointer-events-none absolute left-0 top-0 h-[400%] w-[400%] origin-top-left scale-[0.25] border-0"
        />
      </div>
      <div className="flex items-start justify-between gap-3 px-4 py-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- the template's own generated logo */}
        <img src={logo} width={32} height={32} alt="" className="h-8 w-8 shrink-0 rounded-md p-1.5 ring-1 ring-line/40" style={{ background: doc.style.roles.background }} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-ink">{entry.brand} <span className="text-muted">{entry.kindLabel}</span></p>
          <p className="truncate font-mono text-[10.5px] uppercase tracking-wide text-muted">
            {entry.styleLabel} · {entry.industry}
          </p>
        </div>
        <span
          className="shrink-0 rounded-full border border-line/50 px-2 py-0.5 font-mono text-[10px] text-muted"
          title={`audit_page score ${entry.score}/100`}
        >
          {entry.grade} · {entry.score}
        </span>
      </div>
    </Link>
  );
}
