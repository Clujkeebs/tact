import { designLogo } from "@/lib/tools/design-logo";
import { makeCreatives } from "@/lib/tools/make-creatives";
import { DesignLogoInput, MakeCreativesInput } from "@/lib/tools/schemas-brand";

/**
 * "Made with Tact": three fictional sample brands, each run through design_logo
 * and make_creatives exactly as an agent would call them. Nothing here is
 * hand-drawn; change a brief and the artwork changes with it.
 */
const SAMPLES = [
  { brand: "Northwind", industry: "logistics software", vibe: "fast, bold, modern", scheme: "light" as const, headline: "Every shipment, one dashboard", cta: "Start free" },
  { brand: "Calma", industry: "wellness", vibe: "calm, warm, organic", scheme: "light" as const, headline: "Ten quiet minutes a day", cta: "Try a session" },
  { brand: "Ledgerly", industry: "fintech accounting", vibe: "institutional, trustworthy, clean", scheme: "dark" as const, headline: "Close your books in a day", cta: "See how" },
];

/** The intrinsic size an SVG declares, so the browser can reserve its space. */
function size(svg: string): { width: number; height: number } {
  const width = Number(/width="([\d.]+)"/.exec(svg)?.[1] ?? 64);
  const height = Number(/height="([\d.]+)"/.exec(svg)?.[1] ?? 64);
  return { width: Math.round(width), height: Math.round(height) };
}

function dataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function Showcase() {
  const cards = SAMPLES.map((sample) => {
    const logo = designLogo(DesignLogoInput.parse({ brand: sample.brand, industry: sample.industry, vibe: sample.vibe, scheme: sample.scheme, count: 1 })).concepts[0];
    const ad = makeCreatives(
      MakeCreativesInput.parse({
        product: sample.brand,
        headline: sample.headline,
        cta: sample.cta,
        industry: sample.industry,
        vibe: sample.vibe,
        scheme: sample.scheme,
        logo_symbol: logo.symbol,
        formats: ["og"],
      }),
    ).creatives[0];
    return { ...sample, logo, ad };
  });

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {cards.map((card) => (
        <figure key={card.brand} className="card overflow-hidden">
          <div className="flex items-center justify-between gap-4 p-5" style={{ background: card.logo.colors.paper }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
            <img src={dataUrl(card.logo.svg.horizontal)} {...size(card.logo.svg.horizontal)} alt={`${card.brand} logo, ${card.logo.name}`} className="h-12 w-auto max-w-[70%]" loading="lazy" />
            {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
            <img src={dataUrl(card.logo.svg.app_icon)} width={48} height={48} alt={`${card.brand} app icon`} className="h-12 w-12" loading="lazy" />
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
          <img src={dataUrl(card.ad.svg)} width={card.ad.width} height={card.ad.height} alt={`${card.brand} link-preview ad: ${card.headline}`} className="block aspect-[1200/630] w-full border-t border-line/30" loading="lazy" />
          <figcaption className="flex items-center justify-between gap-3 px-4 py-3 text-xs text-muted">
            <span>
              <span className="text-ink">{card.brand}</span> · {card.industry}
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wide">{card.logo.font.family}</span>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
