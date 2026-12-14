import { designLogo } from "@/lib/tools/design-logo";
import { DesignLogoInput } from "@/lib/tools/schemas-brand";
import { buildTemplate, STYLE_IDS, STYLE_LABELS, templateSlug } from "@/lib/templates/catalog";
import { DIRECTIONS } from "@/lib/templates/directions";
import { getPack } from "@/lib/templates/packs";
import { ShowcaseStage, type ShowcaseBrand } from "./showcase-stage";

/**
 * "A brief in, a brand out": three fictional briefs, each built into a full
 * page in all six art directions. Everything shown is computed at render time
 * from the same engines the API uses: the page is the real template HTML, the
 * mark is design_logo's output, and the palette and type are the page's tokens.
 */
const BRIEFS = [
  { pack: "logistics", open: "kinetic" },
  { pack: "wellness", open: "organic" },
  { pack: "accounting", open: "editorial" },
] as const;

function dataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function Showcase() {
  const brands: ShowcaseBrand[] = BRIEFS.map(({ pack: id, open }) => {
    const pack = getPack(id)!;
    const logo = designLogo(
      DesignLogoInput.parse({ brand: pack.brand, industry: pack.industry, vibe: pack.vibe, scheme: pack.scheme, style: "symbol", count: 1 }),
    ).concepts[0];
    return {
      id,
      name: pack.brand,
      brief: `${pack.label}: ${pack.tagline.charAt(0).toLowerCase()}${pack.tagline.slice(1)}. ${pack.vibe.charAt(0).toUpperCase()}${pack.vibe.slice(1)}.`,
      mark: dataUrl(logo.svg.mark),
      icon: dataUrl(logo.svg.app_icon),
      open,
      directions: STYLE_IDS.map((style) => {
        const doc = buildTemplate({ slug: "", kind: "saas_landing", pack: id, style });
        const r = doc.style.roles;
        return {
          id: style,
          label: STYLE_LABELS[style],
          blurb: DIRECTIONS[style].blurb,
          slug: templateSlug("saas_landing", id, style),
          palette: doc.style.paletteName,
          swatches: [r.background, r.surface, r.text, r.accent, r.secondary],
          heading: doc.style.fonts.heading,
          body: doc.style.fonts.body,
        };
      }),
    };
  });
  return <ShowcaseStage brands={brands} />;
}
