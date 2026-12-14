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
      "Search Tact's 3,000+ audited page templates (every one graded A or B by audit_page) by page type, industry, style or text. Returns slugs to pass to create_project. Free.",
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
      "Read an existing page (URL or HTML) and rebuild it as an editable Tact page in a new style: keeps its headline, calls to action, features, steps, FAQs, pricing and brand colour; drops sections it has nothing to fill. Pass reference_url (e.g. https://www.apple.com) to borrow another site's look: only its design traits are read (light or dark, colour family, type, corners, hero style, section order), never its words, images or logo. With no page yet, pass business (name, description, offers) instead of url. Only remix pages the user owns or may use. Returns the project, what was kept or dropped, and image_briefs: prompts for the hero and detail photos to generate with an image tool and set via update_project. 20 per hour.",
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
  {
    name: "start_mission",
    title: "Start mission mode",
    description:
      "Turn a goal (\"build a waitlist page for my coffee app\", \"find an MCP for Postgres\") into a short plan of concrete steps and get the first one, with the tools to call, the skills to follow and a check. Then do the step and call next_step: every reply is your next instruction, so you keep going until the mission is complete. Free.",
  },
  {
    name: "next_step",
    title: "Report a step and get the next one",
    description:
      "Pass the mission token, the outcome (done, failed, blocked, skipped), a one-line note, the skill ids you used and, on quality-gated steps, evidence (the audit_page grade or verify_fix verdict). Gated steps complete only at grade B or better or with no regression; below the bar you get the fixes and go again. Returns the next step, a retry with a different approach after a failure, a question for the user when blocked, or the final summary. Reported outcomes train skill ranking. Free.",
  },
  {
    name: "find_skills",
    title: "Search the skills library",
    description:
      "Search 200+ playbooks for design, copy, conversion, accessibility, performance, SEO, motion, brand, research, launch, app UI, docs, email, pricing, security, testing, deployment and every section of Tact's proven page layouts. Ranked by match and by how often agents reported each skill worked. Free.",
  },
  {
    name: "get_skill",
    title: "Read a skill",
    description: "One skill's steps, the check that proves it worked, and the Tact tools it uses. Free.",
  },
  {
    name: "find_mcp_servers",
    title: "Find MCP servers for a capability",
    description:
      "Search the official MCP Registry live for servers that add a capability (database, payments, design files, email, analytics...). Each result is checked: active, source repository, remote endpoint or package, updated in the last year, with a trust level and a link to its registry entry. Recommend; never connect one without the user's go-ahead. 20 per hour on Free, 60 on Pro, 300 on Builder.",
  },
  {
    name: "check_sources",
    title: "Check sources before stating facts",
    description:
      "Fetch up to 5 public pages and confirm each exact quote appears on the page. Returns confirmed, quote_not_found, reachable, unreachable or blocked per source. Only state outside facts whose source is confirmed. 10 per hour on Free, 30 on Pro, 150 on Builder.",
  },
  {
    name: "save_checkpoint",
    title: "Save the job's state",
    description:
      "Save a compact state of the job (goal, what is done, decisions, what is next, key files, open questions and the mission token) under a short name. Call it after each milestone and before your context fills up, so a compaction or a new session never loses the thread. Private to the account, kept 30 days. Free.",
  },
  {
    name: "load_checkpoint",
    title: "Resume from a saved state",
    description:
      "Load a saved checkpoint (the most recent one by default) as a resume prompt you can follow with no other context: what is done, what was decided, what to do next and how to continue the mission. Call it first in a new session or right after your context was compacted. Free.",
  },
  {
    name: "context_budget",
    title: "Plan what to keep in context",
    description:
      "List what is in your context window (files, tool outputs, logs, conversation) with rough sizes and get back how full it is, a status (ok, watch, compact_now) and an ordered plan of what to drop or condense first and how. Deterministic estimates, about four characters per token. Free.",
  },
  {
    name: "recall",
    title: "Read what Tact knows about the user",
    description:
      "Call this first in every session. Returns a briefing of what Tact has learned about the person you work for: their rules, preferences, stack, brand facts, permissions and lessons from past mistakes, ranked for the task you describe. Apply it without being asked. Private to the account. Free.",
  },
  {
    name: "remember",
    title: "Remember something about the user",
    description:
      "Save one thing worth knowing next time: a rule ('never use em dashes'), a preference, a stack choice, a brand fact, a permission (what you may do without asking), or a lesson (a mistake and what fixed it). Call it whenever the user states one or you find the cause of a failure. It appears in every future briefing. Free keeps 25, Pro 300, Builder 1,000. Free to call.",
  },
  {
    name: "forget",
    title: "Delete a memory",
    description: "Delete one memory by id, or all of them. Use it when the user says something no longer applies. Free.",
  },
  {
    name: "review_plan",
    title: "Challenge a plan before starting",
    description:
      "Pass the goal and your plan as steps. Returns a verdict (ready, ready_with_notes, revise), the gaps to fix (no check that proves the work, deletes or deploys or messages or payments with nothing guarding them, secrets without a home, too many steps for one context, interface work with no graded audit), the user's rules and past mistakes that apply to this plan, and questions that push past the literal ask. Fix must_fix gaps, then start. Free.",
  },
  {
    name: "export_rules",
    title: "Write the user's rules file",
    description:
      "Turn everything Tact has learned about the user into the rules file your client reads on its own (CLAUDE.md, .cursor/rules, AGENTS.md, Windsurf or Copilot instructions): a working agreement plus their rules, permissions, lessons, preferences, stack and brand facts. For Claude Code it also returns a safe permission allowlist. Write it only with the user's go-ahead. Free.",
  },
] as const;

export type WorkspaceToolName = (typeof WORKSPACE_TOOL_CATALOGUE)[number]["name"];

export const WORKSPACE_TOOL_NAMES: readonly WorkspaceToolName[] = WORKSPACE_TOOL_CATALOGUE.map((tool) => tool.name);

export function workspaceToolMeta(name: WorkspaceToolName): { title: string; description: string } {
  const tool = WORKSPACE_TOOL_CATALOGUE.find((entry) => entry.name === name);
  if (!tool) throw new Error(`Unknown workspace tool: ${name}`);
  return { title: tool.title, description: tool.description };
}
