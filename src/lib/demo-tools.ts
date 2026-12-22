/** Tools the keyless demo can run, shared by the demo page and the free-tool pages. */
export const DEMO_TOOL_NAMES = ["pick_fonts", "pick_colors", "design_logo", "make_creatives", "audit_page"] as const;
export type DemoTool = (typeof DEMO_TOOL_NAMES)[number];

export function isDemoTool(name: string): name is DemoTool {
  return (DEMO_TOOL_NAMES as readonly string[]).includes(name);
}

/**
 * The four tools that build something from a brief. Each panel opens on a saved
 * result for the example brief below, so nobody meets an empty box. The page
 * audit has its own demo (audit-regrade.tsx) and its own saved result.
 */
export const BRIEF_DEMO_TOOLS = ["pick_fonts", "pick_colors", "make_creatives", "design_logo"] as const;
export type BriefDemoTool = (typeof BRIEF_DEMO_TOOLS)[number];

export function isBriefDemoTool(name: string): name is BriefDemoTool {
  return (BRIEF_DEMO_TOOLS as readonly string[]).includes(name);
}

/** The moods the form offers. The first is the one the saved results were built with. */
export const DEMO_VIBES = [
  "institutional, trustworthy, clean",
  "technical, bold, editorial",
  "warm, friendly, calm",
  "luxury, editorial, premium",
  "playful, bright, modern",
] as const;

export interface DemoFields {
  vibe: string;
  industry: string;
  brand: string;
  headline: string;
  cta: string;
}

/**
 * The example brief every form opens on. Northwind is a made-up invoicing app:
 * the same business as the sample pages in the page audit demo.
 */
export const DEMO_BUSINESS = "Northwind";

export const DEMO_DEFAULTS: DemoFields = {
  vibe: DEMO_VIBES[0],
  industry: "invoicing software",
  brand: DEMO_BUSINESS,
  headline: "Send the invoice when the job is done",
  cta: "Start free",
};

/** The creative sizes the demo asks for: one link preview, two social posts and one display ad. */
export const DEMO_CREATIVE_FORMATS = ["og", "instagram_square", "instagram_story", "display_mrec"] as const;

/**
 * The request the demo form sends for a tool. scripts/demo-tools.ts builds the
 * saved results with this same function, so a saved result is what a first
 * press of the button returns for the same fields.
 */
export function demoRequest(tool: BriefDemoTool, fields: DemoFields, markSvg?: string): Record<string, unknown> {
  const industry = fields.industry.trim() ? { industry: fields.industry.trim() } : {};
  const brand = fields.brand.trim();
  switch (tool) {
    case "pick_fonts":
      return { vibe: fields.vibe, ...industry, use_case: "landing", count: 1 };
    case "pick_colors":
      return { brand, mood: fields.vibe, ...industry, scheme: "dark", count: 1 };
    case "design_logo":
      return {
        brand,
        ...industry,
        vibe: fields.vibe,
        scheme: "light",
        ...(markSvg?.trim() ? { mark_svg: markSvg.trim() } : {}),
      };
    case "make_creatives":
      return {
        product: brand,
        headline: fields.headline.trim(),
        cta: fields.cta.trim(),
        vibe: fields.vibe,
        ...industry,
        scheme: "dark",
        formats: [...DEMO_CREATIVE_FORMATS],
      };
  }
}

/**
 * What is wrong with the form, in words a visitor can act on, or null. It is
 * asked before anything is sent, so a slip costs no demo call.
 */
export function demoProblem(tool: BriefDemoTool, fields: DemoFields): string | null {
  const brand = fields.brand.trim();
  if (tool === "make_creatives") {
    if (brand.length < 2) return "Enter a product name of at least 2 letters.";
    if (fields.headline.trim().length < 3) return "Enter a headline of at least 3 letters.";
    if (fields.cta.trim().length < 2) return "Enter a button label of at least 2 letters.";
  } else if (tool !== "pick_fonts" && !brand) {
    return "Enter a brand name.";
  }
  // The starter logos are set in Latin typefaces. Without this check another script comes back as the wrong letter.
  if (tool === "design_logo" && !/[a-z0-9]/i.test(brand.normalize("NFD"))) {
    return "These typefaces have no letters for this name yet. Use the name in Latin letters, or paste a mark your agent drew below.";
  }
  return null;
}

/** The headline limits of the sizes in a make_creatives result, longest first, read from the checks it reports. */
export function headlineLimits(data: unknown): number[] {
  const creatives = (data as { creatives?: { checks?: { rule: string }[] }[] } | null)?.creatives ?? [];
  const limits = creatives.flatMap((creative) => (creative.checks ?? []).flatMap((check) => Number(/^Headline ≤ (\d+)/.exec(check.rule)?.[1]) || []));
  return [...new Set(limits)].sort((a, b) => b - a);
}

/** One line of type as glyph outlines in a 1000-unit em, baseline at y = 0. */
export interface SpecimenLine {
  text: string;
  family: string;
  weight: number;
  /** Advance width of the whole line, in the same units. */
  width: number;
  glyphs: { d: string; x: number }[];
}

/**
 * The saved font pairing set in its real letterforms. The page draws these
 * outlines itself, so the saved result shows the faces without loading a font
 * from anywhere. A live result loads the web fonts instead.
 */
export interface FontSpecimen {
  heading: SpecimenLine;
  body: SpecimenLine;
}

/** One saved first result: the request it answers and the tool's `data`, as the API returns it. */
export interface SavedDemo {
  request: Record<string, unknown>;
  data: unknown;
  /** Only on the font pairing, and null when a face has no outlines. */
  specimen?: FontSpecimen | null;
}

export type SavedDemos = Record<BriefDemoTool, SavedDemo>;

/** What the page audit demo grades a page for. The sample pages and a visitor's page use the same goal. */
export const DEMO_AUDIT_GOAL = "signup";

/** The request the page audit demo sends: a public address, or pasted HTML. */
export function demoAuditRequest(page: { url: string } | { html: string }): Record<string, unknown> {
  return { ...page, goal: DEMO_AUDIT_GOAL };
}

/**
 * The largest request body the keyless demo reads, in characters. The route
 * enforces it; the page audit form reads it to say how much HTML fits.
 */
export const DEMO_BODY_LIMIT = 64_000;
