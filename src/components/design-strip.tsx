import { designLogo } from "@/lib/tools/design-logo";
import { makeCreatives } from "@/lib/tools/make-creatives";
import { pickColors } from "@/lib/tools/pick-colors";
import { PickColorsInput } from "@/lib/tools/schemas";
import { DesignLogoInput, MakeCreativesInput } from "@/lib/tools/schemas-brand";
import { DirectionsDemo, type Brief, type Kit } from "./design-directions";

/**
 * The example businesses behind the three page directions, on /redesign and in
 * the home page demo. `industry`, `vibe` and `scheme` are what the keyless
 * design tools are asked for, so one kind of business gets one palette across
 * its logos, its ads and the swatches shown beside them.
 */
export const BRIEFS: readonly Brief[] = [
  { label: "Furniture", photo: "furniture", brand: "Alder", headline: "Objects for living.", action: "Shop the collection", items: ["Seating", "Tables", "Lighting"], industry: "furniture", vibe: "warm, friendly, calm", scheme: "light" },
  { label: "Coffee", photo: "coffee", brand: "Offset", headline: "Roasted to order.", action: "Find your roast", items: ["Single origin", "Blends", "Subscriptions"], industry: "coffee", vibe: "warm, earthy, handcrafted", scheme: "light" },
  { label: "Software", photo: "devtools", brand: "Trace", headline: "Find the slow query.", action: "Open the demo", items: ["Query profiler", "Live traces", "Alerts"], industry: "developer tools", vibe: "technical, bold, editorial", scheme: "dark" },
  { label: "Travel", photo: "travel", brand: "Tideway", headline: "Take the long way.", action: "Explore trips", items: ["Coast", "Mountains", "Cities"], industry: "travel", vibe: "warm, friendly, calm", scheme: "light" },
];

/** The ad sizes in the strip: a link preview, a feed post, a story and a display ad. */
export const AD_FORMATS = ["og", "instagram_square", "instagram_story", "display_mrec"] as const;

/* The three tools are pure functions, so the saved first result is drawn here
   with the same inputs the browser later posts to /api/demo for a typed name
   (see draw() in design-directions.tsx: keep the two in step). */
function kitFor(brief: Brief): Kit {
  const taste = { industry: brief.industry, vibe: brief.vibe, scheme: brief.scheme };
  const logo = designLogo(DesignLogoInput.parse({ brand: brief.brand, ...taste }));
  const made = makeCreatives(MakeCreativesInput.parse({ product: brief.brand, headline: brief.headline, cta: brief.action, formats: [...AD_FORMATS], ...taste }));
  const [palette] = pickColors(PickColorsInput.parse({ mood: brief.vibe, industry: brief.industry, scheme: brief.scheme, count: 1 })).palettes;
  return {
    brand: brief.brand,
    paper: logo.brief.construction.colors.paper,
    logos: logo.starters.map(starter => ({ id: starter.id, title: starter.title, svg: starter.horizontal })),
    ads: made.creatives.map(ad => ({ format: ad.format, platform: ad.platform, width: ad.width, height: ad.height, svg: ad.svg, checks: ad.checks.map(check => check.ok) })),
    palette: { name: palette.name, roles: { ...palette.roles }, worst: palette.wcag.worst_ratio, aa: palette.wcag.aa_text },
    type: { heading: made.brand.font.heading, body: made.brand.font.body },
  };
}

const drawn = new Map<string, Kit | null>();

/**
 * What the design tools return for an example brief, drawn once per server
 * process. Null when a tool throws: the page then renders without a saved
 * result and the browser asks the demo API instead, so a tool fault never
 * takes the page down.
 */
export function savedKit(brief: Brief = BRIEFS[0]): Kit | null {
  if (!drawn.has(brief.photo)) {
    try {
      drawn.set(brief.photo, kitFor(brief));
    } catch (error) {
      console.error("design strip: the saved result could not be drawn", error);
      drawn.set(brief.photo, null);
    }
  }
  return drawn.get(brief.photo) ?? null;
}

/**
 * Demo 5, "When the job is a page": one brand name, three page directions that
 * follow it as it is typed, and a strip of what the design tools return for it
 * (logos, ad sizes, the palette with its contrast). Takes no props.
 */
export function PagesDemo() {
  const kit = savedKit();
  // Pass only URLs and layout data through the server component boundary.
  // The original SVG remains available to the static asset route.
  const saved = kit && { ...kit, ads: kit.ads.map(({ format, platform, width, height, checks }) => ({
    format, platform, width, height, checks, asset: `/demo-art/${format}.svg`,
  })) };
  return <DirectionsDemo briefs={BRIEFS} formats={AD_FORMATS} saved={saved} />;
}
