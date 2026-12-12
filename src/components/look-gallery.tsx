import { BRAND_BRIEF } from "@/data/brand-brief";
import { designPage } from "@/lib/tools/design-page";
import { CopyPrompt } from "@/components/copy-prompt";

/**
 * The ranked looks for the site's own brief: each variation is a different
 * font pairing and palette, computed by design_page at render time. Nothing is
 * client-side, so no extra fonts load; the names and swatches are the look.
 */
const LOOK_COUNT = 6;

export function LookGallery() {
  const looks = Array.from({ length: LOOK_COUNT }, (_, variation) => {
    const spec = designPage({ ...BRAND_BRIEF, variation } as Parameters<typeof designPage>[0]);
    const { typography, palette, contrast, colors } = spec.tokens;
    return {
      variation,
      heading: typography.heading.family,
      body: typography.body.family,
      palette: palette.name,
      swatches: [colors.background, colors.surface, colors.text, colors.accent, colors.secondary],
      worst: contrast.worst_ratio,
      aaa: contrast.aaa_text,
      current: variation === BRAND_BRIEF.variation,
      prompt: `Call Tact's design_page with the brief "${BRAND_BRIEF.brief}", page_type "${BRAND_BRIEF.page_type}", vibe "${BRAND_BRIEF.vibe}", scheme "${BRAND_BRIEF.scheme}" and variation ${variation}. Build the page from the returned tokens: apply tokens.css, the Tailwind theme and the section classes, and keep the contrast results.`,
    };
  });

  return (
    <div className="mt-12 overflow-x-auto">
      <ul className="grid min-w-[640px] gap-px overflow-hidden rounded-card border border-line/60 bg-line/40 md:min-w-0 md:grid-cols-2 lg:grid-cols-3">
        {looks.map((look) => (
          <li key={look.variation} className="flex flex-col gap-4 bg-background p-5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                Look {String(look.variation).padStart(2, "0")}
              </span>
              {look.current ? (
                <span className="rounded-sm border border-accent/60 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-accent">
                  This site
                </span>
              ) : null}
            </div>
            <p className="text-lg text-ink">
              {look.heading} <span className="text-muted">/ {look.body}</span>
            </p>
            <div className="flex overflow-hidden rounded-control border border-line/60" aria-hidden="true">
              {look.swatches.map((colour, index) => (
                <span key={`${index}-${colour}`} className="h-8 flex-1" style={{ background: colour }} />
              ))}
            </div>
            <p className="font-mono text-[11px] text-muted">
              {look.palette} · {look.worst}:1 {look.aaa ? "AAA" : "AA"}
            </p>
            <div className="mt-auto">
              <CopyPrompt text={look.prompt} label={`look ${look.variation}`} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
