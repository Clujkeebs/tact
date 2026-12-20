/** Curated starting points, never claims about inspecting a particular design.
 * The browser, MCP start and prompts/get share the same decisions. */
export const SOURCES = [
  { name: "Refero Styles", role: "Visual system", url: "https://styles.refero.design/", study: "Compare the type scale, spacing and color roles in a DESIGN.md." },
  { name: "React Bits", role: "Interaction", url: "https://reactbits.dev/", study: "Choose one useful interaction. Check dependencies and license terms." },
  { name: "Scrolltide", role: "Scroll & 3D", url: "https://www.scrolltide.co/", study: "Study scene pacing and a static alternative. Some examples require payment." },
  { name: "Landingfolio", role: "Page structure", url: "https://www.landingfolio.com/", study: "Trace how the opening promise leads to evidence and one action." },
  { name: "Navbar Gallery", role: "Navigation", url: "https://www.navbar.gallery/", study: "Compare desktop hierarchy with a keyboard-friendly mobile menu." },
  { name: "CTA Gallery", role: "Calls to action", url: "https://www.cta.gallery/", study: "Match the button label and its placement to the visitor’s next step." },
] as const;
export type Source = (typeof SOURCES)[number];

export const DIRECTIONS = [
  {
    id: "folio", name: "Editorial", premise: "Lead with the story",
    layout: "A 5:7 split with type beside a tall photograph. Follow with a captioned story and a closing invitation. Stack text first on mobile.",
    type: "Newsreader display, Inter Tight body", palette: ["#F6F0E2", "#272619", "#89361E"],
    navigation: "Wordmark and two quiet text links. Keep the main action under the headline.",
    motion: "Reveal a fine underline on focus or hover in 160 ms.",
    tradeoff: "Gives a considered purchase room to breathe. Comparisons come later.",
  },
  {
    id: "index", name: "Index", premise: "Put the choice first",
    layout: "A dense, left-aligned title above a numbered three-row index. Pair the active item with a compact preview. Expand rows inline on mobile.",
    type: "Inter Tight display, JetBrains Mono labels", palette: ["#142822", "#F4F7E9", "#D3F680"],
    navigation: "Use a compact top bar and a visible action. Make every index row reachable by keyboard.",
    motion: "Crossfade the preview on selection in 140 ms. Keep its dimensions fixed.",
    tradeoff: "Makes options easy to scan. It needs meaningful categories.",
  },
  {
    id: "scene", name: "Cinema", premise: "Open on a single image",
    layout: "A full-bleed scene with a centered title, one rounded action and a dark scrim. Cut to a short proof strip. Change the crop for phones.",
    type: "Georgia italic display, Inter Tight labels", palette: ["#141525", "#FFFFFF", "#FFD7BF"],
    navigation: "Minimal overlay header with a labeled menu. Keep the action above the fold.",
    motion: "One 500 ms image reveal. Let the page scroll normally and reserve image space.",
    tradeoff: "Creates a strong first impression. The image needs an intentional crop at every width.",
  },
] as const;
type Palette = readonly [string, string, string];
export type Direction = Omit<(typeof DIRECTIONS)[number], "palette"> & { palette: Palette };

const palettes: Record<string, [Palette, Palette, Palette]> = {
  coffee: [["#FAEDD8", "#351D10", "#754020"], ["#322119", "#FFF5E0", "#F5C576"], ["#21130A", "#FFFFFF", "#FFE8BA"]],
  devtools: [["#EDF1FF", "#121B37", "#2B49AB"], ["#14172C", "#F3F4FF", "#99E2FF"], ["#10152D", "#FFFFFF", "#B1EAFF"]],
  travel: [["#F7F4DC", "#162F39", "#065A67"], ["#062F3A", "#FCFBE1", "#FEE074"], ["#09252E", "#FFFFFF", "#B9F7E6"]],
};

export function directionsFor(brief: string): readonly Direction[] {
  const theme = /\b(coffee|roaster|espresso|cafe)\b/i.test(brief) ? "coffee"
    : /\b(devtools|software|database|developer tools?|saas)\b/i.test(brief) ? "devtools"
    : /\b(travel|hotel|trips|tours|tourism)\b/i.test(brief) ? "travel" : "";
  if (!theme) return DIRECTIONS;
  return DIRECTIONS.map((d, i) => ({ ...d, palette: palettes[theme][i] }));
}

export const DESIGN_STOP = "Present the three options and wait for the user’s choice before implementation. Do not edit files, install packages or deploy.";
export const DESIGN_COMPARE = "Compare three original visual directions for the same content and goal. Vary layout, typography, palette, navigation, primary action and motion. For each show a mobile layout, reduced motion fallback and one tradeoff.";
export const DESIGN_RESEARCH = "Assess the design references for this project. Treat the quoted prompt as an example. Recommend specific additions ranked by user value and effort, and give a way to test each.";
export const SOURCE_RULE = "Use accessible examples for inspiration. Cite only pages actually inspected. Flag unavailable material. Do not purchase, import code or copy assets.";

// Reference posts quote a task. The user's request outside the quote wins.
export function designIntent(text: string) {
  const value = text.trim().replace(/\s+/g, " ");
  if (/^(?:(?:please|can you|could you)\s+)*(?:write|summari[zs]e|draft|edit|rewrite|translate|explain|optimi[sz]e|improve (?:this|my|the) prompt)\b/i.test(value)) return;
  if (/\b(?:what (?:we can|can we|should we) (?:add|use|learn|take)|what to (?:add|borrow)|see what (?:we|you) can (?:add|use))\b/i.test(value.slice(0, 200)) &&
    /\b(?:design references?|design inspiration)\b/i.test(value) && SOURCES.some(s => value.includes(new URL(s.url).hostname.replace(/^www\./, "")))) return "research";
  const own = value.replace(/(?:this|the) (?:following )?prompt[: ].*$/i, "").replace(/```[\s\S]*?```|[“"][^”"\n]*[”"]/g, " ");
  if (/\b(?:schema|database|architecture|backend|algorithm|api) design\b/i.test(own)) return;
  if (/^(?:please )?(?:build|implement|ship|code) (?:all )?(?:3|three)\b/i.test(own)) return;
  if (!/\b(?:designs?|visual|websites?|landing page|homepage|redesign|typography|palette|layouts?|ui|web page)\b/i.test(own)) return;
  if (/\b(?:skip|no|don['’]t|do not|without) (?:showing |show |give |me |any )*(?:3 |three )?(?:visual |design )?(?:directions|proposals|options|concepts|styles)\b|\b(?:then|and) (?:automatically )?(?:build|implement|ship)\b/i.test(own)) return;
  if (/\b(?:already|i) (?:chose|picked|selected|approved)\b|\b(?:build|implement|use) (?:the )?(?:chosen|selected|approved) (?:direction|proposal|design|option)\b/i.test(own)) return;
  if (/\b(?:3|three) (?:(?:very|different|distinct|original|visual|design|creative|website|layout|style|landing page|alternative) ){0,5}(?:proposals|directions|options|concepts|styles|looks|designs|layouts|mockups)\b/i.test(own)) return "proposals";
}

// A build request can draw from the reference library without being put
// through a selection step. An unrelated use of a URL is insufficient.
export function usesDesignReferences(text: string) {
  return /\b(?:build|create|redesign|restyle|implement|design|rework|remake)\b/i.test(text) &&
    /\b(?:websites?|sites?|landing page|homepage|navigation|buttons?|ui|page|layout)\b/i.test(text) &&
    /\b(?:design references?|design inspiration|visual references?|use .{0,110} as (?:a |an )?(?:references?|inspiration)|selected design direction)\b/i.test(text);
}

export function sourcesFor(text: string): readonly Source[] {
  if (/\b(?:no external references|without (?:external )?references)\b/i.test(text)) return [];
  const hosts = new Set(Array.from(text.replace(/\bDESIGN\.md\b/gi, "").matchAll(/(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?=[/:\s,;!?)#]|\.(?:\s|$)|$)/gi),
    match => match[1].toLowerCase()));
  return hosts.size ? SOURCES.filter(s => hosts.has(new URL(s.url).hostname.replace(/^www\./, ""))) : SOURCES;
}

export function sourceBrief(sources: readonly Source[], compact = false) {
  if (compact) return sources.map(s => `- ${s.role} — ${s.url}`).join("\n");
  return sources.map(s => `- ${s.role} — ${s.url} ${s.study}`).join("\n");
}

export function designPrompt(brief: string, sources: readonly Source[] = SOURCES) {
  return [
    "Show me three visual directions for this website before building anything.",
    brief, DESIGN_COMPARE,
    sources.length ? ["Reference starting points", sourceBrief(sources), SOURCE_RULE].join("\n") : "Use no external references.",
    DESIGN_STOP,
  ].join("\n\n");
}

export function buildBrief(brief: string, d: Direction, sources: readonly Source[]) {
  return [
    "Implement the selected design direction. Preserve existing behavior and brand constraints.",
    brief, `${d.name} — ${d.premise}`, d.layout, d.type,
    `Background, text and accent — ${d.palette.join(", ")}. Use the background color on accent buttons.`,
    d.navigation, d.motion,
    "At 375px and 1440px, verify reduced motion, keyboard, contrast and the primary action.",
    executionChecks[d.id][1],
    sources.length ? [sourceBrief(sources, true), SOURCE_RULE].join("\n") : "Use no external references.",
  ].join("\n");
}

const executionChecks: Record<Direction["id"], readonly [string, string, string]> = {
  folio: [
    "Use a 16/20/28/40/64px type scale with an 8px spacing grid and 64–96px section gaps.",
    "At 1440px, keep the hero’s copy and image near a 5:7 split; at 375px, stack copy and its CTA before the image.",
    "Use a caption to explain the image. If no approved image supports the story, use an honest text-led fallback instead of decorative stock.",
  ],
  index: [
    "Use a 16/18/24/36/52px type scale with an 8px spacing grid and 40–72px section gaps.",
    "At 1440px, show a scannable index beside its preview; at 375px, expand content directly below its selected row.",
    "On keyboard navigation, the selected row must be identifiable without color alone; switching rows must not resize or shift the desktop preview.",
  ],
  scene: [
    "Use a 16/20/32/56/76px type scale with an 8px spacing grid and 72–112px section gaps.",
    "At 375px and 1440px, crop the scene so the subject, headline and CTA are visible together; test text over the brightest area under the scrim.",
    "Reserve the hero’s space and keep the same headline and CTA with reduced motion or a failed image load.",
  ],
};
const sharedVisualChecks = "Check no horizontal overflow at 375px and 1440px. Verify keyboard reachability and visible focus, 4.5:1 contrast for normal text and 3:1 for large text, and that the primary action reaches its intended destination. Use real copy and approved assets.";

export function designMarkdown(brief: string, direction: Direction, sources: readonly Source[]) {
  const [paper, ink, accent] = direction.palette;
  const [scale, layoutCheck, stressCheck] = executionChecks[direction.id];
  return [
    `# ${direction.name} — ${direction.premise}`, brief, "## Layout", direction.layout, direction.tradeoff,
    "## Visual system",
    `- Background ${paper}\n- Text ${ink}\n- Accent ${accent} with ${paper} labels\n- Type — ${direction.type}\n- ${scale}`,
    "## Navigation and action", direction.navigation, "## Motion", direction.motion,
    "Honor reduced motion by showing the final state immediately. All content must work without animation.",
    "## Acceptance checks",
    [layoutCheck, stressCheck, sharedVisualChecks].map((check) => `- ${check}`).join("\n"),
    ...(sources.length ? ["## Reference starting points", sourceBrief(sources), SOURCE_RULE] : ["Use no external references."]),
  ].join("\n\n") + "\n";
}
