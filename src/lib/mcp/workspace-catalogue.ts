/**
 * Studio workspace tools: MCP-only, unmetered, scoped to the key's account.
 *
 * The MCP server registers them with these titles and descriptions, and
 * `llms.txt` lists them from the same catalogue, so an agent that reads either
 * front door sees the same tools.
 */
export const WORKSPACE_TOOL_CATALOGUE = [
  {
    name: "list_templates",
    title: "Browse the template library",
    description:
      "Search Tact's 1,000+ audited page templates (every one graded A or B by audit_page) by page type, industry, style or text. Returns slugs to pass to create_project. Free.",
  },
  {
    name: "create_project",
    title: "Start a Studio project",
    description:
      "Create a page project in the user's Tact Studio from a template slug (see list_templates) or a blank page kind. The user can open studio_url to watch and edit alongside you. Free.",
  },
  {
    name: "remix_site",
    title: "Remix a site into a Studio project",
    description:
      "Read an existing page (URL or HTML) and rebuild it as an editable Tact page in a new style: keeps its headline, calls to action, features, steps, FAQs, pricing and brand colour; drops sections it has nothing to fill. Only remix pages the user owns or may use. Returns the project and what was kept or dropped. 20 per hour.",
  },
  {
    name: "list_projects",
    title: "List Studio projects",
    description: "The user's Studio projects, newest first, with versions and recent activity.",
  },
  {
    name: "get_project",
    title: "Read a Studio project",
    description:
      "The project's full page document (brand, style tokens, sections, content) and recent activity, including edits the user just made in Studio. Read it before editing.",
  },
  {
    name: "update_project",
    title: "Edit a Studio project",
    description:
      "Apply a small patch; the user sees it live in Studio. `set` maps paths to values: brand.name, brand.tagline, content.headline, content.subhead, content.cta, content.ctaSecondary, content.reassurance, content.closing, content.eyebrow, content.product.{name,price,detail}, style.roles.{background,surface,border,text,textMuted,accent,accentText,secondary} (6-digit hex), style.radius (sharp|soft|round), and whole arrays content.features|steps|faqs|tiers|items or sections. `restyle` re-picks palette and fonts from a mood; add `variant` (0-23) for the next ranked look on the same mood. `kind` switches page type. Always pass a one-line `summary`. Never invent testimonials or numbers. Returns contrast warnings if a colour change hurts readability.",
  },
  {
    name: "export_project",
    title: "Export a Studio project as HTML",
    description:
      "The finished page as one self-contained HTML document (inline CSS, Google Fonts link, no JavaScript). Write it to the user's codebase or hand it to a host.",
  },
] as const;

export type WorkspaceToolName = (typeof WORKSPACE_TOOL_CATALOGUE)[number]["name"];

export const WORKSPACE_TOOL_NAMES: readonly WorkspaceToolName[] = WORKSPACE_TOOL_CATALOGUE.map((tool) => tool.name);

export function workspaceToolMeta(name: WorkspaceToolName): { title: string; description: string } {
  const tool = WORKSPACE_TOOL_CATALOGUE.find((entry) => entry.name === name);
  if (!tool) throw new Error(`Unknown workspace tool: ${name}`);
  return { title: tool.title, description: tool.description };
}
