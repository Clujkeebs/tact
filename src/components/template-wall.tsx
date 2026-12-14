import Link from "next/link";
import { STYLE_LABELS, templateIdentity, templateSlug, type StyleId } from "@/lib/templates/catalog";
import { getPack } from "@/lib/templates/packs";

/**
 * A slow wall of real template pages under the hero. Each tile is a screenshot
 * of the page the link opens (public/shots, captured from the renderer), so
 * what moves past is the product, not an illustration of it.
 */
const ROWS: [string, StyleId][][] = [
  [
    ["coffee", "cinematic"],
    ["fashion", "atelier"],
    ["devtools", "kinetic"],
    ["travel", "cinematic"],
    ["accounting", "editorial"],
    ["furniture", "atelier"],
    ["restaurant", "cinematic"],
  ],
  [
    ["wellness", "atelier"],
    ["real-estate", "cinematic"],
    ["ai-assistant", "product"],
    ["fitness", "cinematic"],
    ["logistics", "blueprint"],
    ["photography", "cinematic"],
    ["energy", "atelier"],
  ],
];

function Tile({ pack, style, clone }: { pack: string; style: StyleId; clone: boolean }) {
  const brand = getPack(pack) ? templateIdentity({ kind: "saas_landing", pack, style }).name : pack;
  return (
    <Link
      href={`/templates/${templateSlug("saas_landing", pack, style)}`}
      className="wall-tile group"
      aria-hidden={clone || undefined}
      tabIndex={clone ? -1 : undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- small pre-sized screenshots, lazy below the fold */}
      <img src={`/shots/${pack}-${style}.webp`} width={720} height={450} alt={clone ? "" : `${brand} landing page in the ${STYLE_LABELS[style]} direction`} loading="lazy" decoding="async" />
      <span className="wall-caption">
        <span className="text-ink">{brand}</span>
        <span>{STYLE_LABELS[style]}</span>
      </span>
    </Link>
  );
}

export function TemplateWall() {
  return (
    <div className="wall" aria-label="Pages from the template library">
      {ROWS.map((row, index) => (
        <div key={index} className={`wall-row ${index % 2 ? "wall-row-back" : ""}`}>
          <div className="wall-track">
            {[false, true].map((clone) => row.map(([pack, style]) => <Tile key={`${pack}-${style}-${clone}`} pack={pack} style={style} clone={clone} />))}
          </div>
        </div>
      ))}
    </div>
  );
}
