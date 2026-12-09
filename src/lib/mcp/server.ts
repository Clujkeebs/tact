import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { toolEnvelope } from "../api/envelope";
import { ApiError } from "../errors";
import { TOOL_LIST } from "../tools";
import { executeTool } from "../tools/execute";
import { PromptArgumentError, PROMPTS, renderPrompt } from "../prompts";
import { mcpNameForSaved } from "../prompts/saved";
import { CreateProjectInput, createProject, patchProject, projectHtml, projectView, requireProject } from "../projects/service";
import { remixToProject } from "../projects/remix-handler";
import { searchLibrary } from "../templates/library";
import { PAGE_KINDS } from "../templates/types";
import { UsageLimitError } from "../usage";
import type { Store } from "../store/types";
import type { Plan, SavedPromptRecord } from "../types";

/**
 * MCP server (Streamable HTTP, stateless).
 *
 * One server instance per request: no session state to leak between tenants, and
 * it works on Vercel's serverless runtime. Every tool returns compact JSON plus a
 * usage block, and quota errors carry a ready-to-quote upgrade message so the
 * calling agent can tell its human what to do.
 */

export interface McpContext {
  store: Store;
  userId: string;
  apiKeyId: string | null;
  plan: Plan;
  /** Admin account: tool calls are not counted against the monthly cap and Studio limits are higher. */
  admin?: boolean;
  appUrl: string;
  analyticsConsent?: boolean;
  now?: Date;
  /** The account's saved prompts, served as `my_<name>`. Loaded only for prompt requests. */
  savedPrompts?: SavedPromptRecord[];
}

const INSTRUCTIONS = `Tact is a design and conversion intelligence API for coding agents.

Use it before writing UI:
1. design_page for a complete page spec in one call (layout, type, colour, spacing, CSS and section classes), or get_layout_patterns when you only need the section order.
2. pick_fonts and pick_colors for individual tokens, or to explore alternatives to the spec.
3. optimize_copy for the hero headline and CTA.
4. choose_images for art direction and stock search queries beyond the hero.
5. audit_page on the built page to score it and get prioritized fixes.
6. verify_fix after applying them, comparing the previous deployment or saved HTML with the current page.

To build a page together with the user, use the Studio workspace tools: list_templates to find a starting point, create_project (or remix_site for an existing URL), then update_project with small patches — the user watches each change live in Tact Studio and can edit at the same time. export_project returns the finished HTML.

For a whole job, start from a prompt (prompts/list): build_landing_page, waitlist_page, redesign_page, fix_audit_findings, brand_system or conversion_copy. Each names the tools to call in order and a definition of done.
After audit_page or verify_fix, read meta.reprompt in the response (or use the reprompt prompt): it lists what to fix next, how to check it, and when to stop. Follow its status: done = report and stop, retry = fix and verify again, revert = undo the last change, escalate = stop and tell the user.

Every response is JSON. Apply the returned CSS variables, Tailwind config and markup directly.
Do not invent testimonials, numbers or logos. Only use proof values the user supplied.
If a call returns code "usage_limit_exceeded", quote error.message to the user verbatim — it contains the upgrade link.`;

function errorPayload(tool: string, error: unknown) {
  if (error instanceof UsageLimitError) {
    return {
      ok: false,
      tool,
      error: {
        code: error.code,
        message: error.message,
        ...error.details,
      },
    };
  }
  if (error instanceof ApiError) {
    return {
      ok: false,
      tool,
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
        retryable: error.retryable,
      },
    };
  }
  console.error("[tact] MCP tool failure", error);
  return {
    ok: false,
    tool,
    error: {
      code: "internal_error",
      message: "The tool failed unexpectedly. Retry once; if it persists, contact support.",
      retryable: true,
    },
  };
}

export function createTactMcpServer(context: McpContext): McpServer {
  const server = new McpServer(
    { name: "tact", version: "1.0.0", title: "Tact — design & conversion intelligence" },
    { instructions: INSTRUCTIONS },
  );

  for (const definition of TOOL_LIST) {
    server.registerTool(
      definition.name,
      {
        title: definition.title,
        description: definition.description,
        inputSchema: definition.inputShape,
        annotations: definition.annotations,
      },
      async (args: Record<string, unknown>) => {
        try {
          const result = await executeTool({
            tool: definition.name,
            input: args,
            store: context.store,
            userId: context.userId,
            apiKeyId: context.apiKeyId,
            plan: context.plan,
            unmetered: context.admin,
            appUrl: context.appUrl,
            analyticsConsent: context.analyticsConsent === true,
            now: context.now,
          });
          return {
            content: [{ type: "text" as const, text: JSON.stringify(toolEnvelope(result, context.appUrl)) }],
          };
        } catch (error) {
          return {
            isError: true,
            content: [{ type: "text" as const, text: JSON.stringify(errorPayload(definition.name, error)) }],
          };
        }
      },
    );
  }

  registerWorkspaceTools(server, context);

  for (const prompt of PROMPTS) {
    const argsSchema: Record<string, z.ZodString | z.ZodOptional<z.ZodString>> = {};
    for (const arg of prompt.arguments) {
      const field = z.string().describe(arg.description);
      argsSchema[arg.name] = arg.required ? field : field.optional();
    }
    server.registerPrompt(
      prompt.name,
      { title: prompt.title, description: prompt.description, argsSchema },
      (args: Record<string, string | undefined>) => {
        try {
          const rendered = renderPrompt(prompt.name, args);
          return {
            description: prompt.description,
            messages: [{ role: "user" as const, content: { type: "text" as const, text: rendered?.text ?? "" } }],
          };
        } catch (error) {
          if (error instanceof PromptArgumentError) throw new Error(error.message);
          throw error;
        }
      },
    );
  }

  for (const saved of context.savedPrompts ?? []) {
    server.registerPrompt(
      mcpNameForSaved(saved.name),
      { title: saved.title, description: `Your saved prompt "${saved.title}" from the Tact dashboard.` },
      () => ({
        messages: [{ role: "user" as const, content: { type: "text" as const, text: saved.body } }],
      }),
    );
  }

  return server;
}


/** Studio workspace tools: unmetered, scoped to the key's account. */
export const WORKSPACE_TOOL_NAMES = [
  "list_templates",
  "create_project",
  "remix_site",
  "list_projects",
  "get_project",
  "update_project",
  "export_project",
] as const;

function ok(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify({ ok: true, ...(value as object) }) }] };
}

function registerWorkspaceTools(server: McpServer, context: McpContext) {
  const wrap =
    <A,>(name: string, fn: (args: A) => Promise<ReturnType<typeof ok>>) =>
    async (args: A) => {
      try {
        return await fn(args);
      } catch (error) {
        return { isError: true, content: [{ type: "text" as const, text: JSON.stringify(errorPayload(name, error)) }] };
      }
    };
  const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
  const write = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

  server.registerTool(
    "list_templates",
    {
      title: "Browse the template library",
      description: "Search Tact's 1,000+ audited page templates (every one graded A or B by audit_page) by page type, industry, style or text. Returns slugs to pass to create_project. Free.",
      inputSchema: {
        kind: z.enum(PAGE_KINDS).optional(),
        industry: z.string().max(40).optional().describe("Content pack id, e.g. coffee, devtools, fintech"),
        style: z.enum(["signature", "minimal", "bold"]).optional(),
        q: z.string().max(80).optional(),
        page: z.number().int().min(1).max(100).optional(),
      },
      annotations: readOnly,
    },
    wrap("list_templates", async (args: { kind?: string; industry?: string; style?: string; q?: string; page?: number }) => {
      const result = searchLibrary(args);
      return ok({
        total: result.total,
        page: result.page,
        pages: result.pages,
        templates: result.entries.map((entry) => ({ slug: entry.slug, title: entry.title, grade: entry.grade, score: entry.score })),
      });
    }),
  );

  server.registerTool(
    "create_project",
    {
      title: "Start a Studio project",
      description: "Create a page project in the user's Tact Studio from a template slug (see list_templates) or a blank page kind. The user can open studio_url to watch and edit alongside you. Free.",
      inputSchema: {
        template: z.string().max(120).optional(),
        kind: z.enum(PAGE_KINDS).optional(),
        name: z.string().max(80).optional(),
      },
      annotations: write,
    },
    wrap("create_project", async (args: { template?: string; kind?: (typeof PAGE_KINDS)[number]; name?: string }) => {
      const input = CreateProjectInput.parse(args);
      const project = await createProject(context.store, context.userId, { ...input, by: "agent", admin: context.admin });
      return ok({ project: projectView(project, { appUrl: context.appUrl }) });
    }),
  );

  server.registerTool(
    "remix_site",
    {
      title: "Remix a site into a Studio project",
      description:
        "Read an existing page (URL or HTML) and rebuild it as an editable Tact page in a new style: keeps its headline, calls to action, features, steps, FAQs, pricing and brand colour; drops sections it has nothing to fill. Only remix pages the user owns or may use. Returns the project and what was kept or dropped. 20 per hour.",
      inputSchema: {
        url: z.string().url().max(2048).optional(),
        html: z.string().min(50).max(1_000_000).optional(),
        mood: z.string().max(160).optional(),
        scheme: z.enum(["light", "dark"]).optional(),
        keep_brand_color: z.boolean().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    wrap("remix_site", async (args: Record<string, unknown>) => {
      const { project, kept, dropped } = await remixToProject(context.store, context.userId, args, "agent", context.admin);
      return ok({ project: projectView(project, { includeDoc: false, appUrl: context.appUrl }), kept, dropped });
    }),
  );

  server.registerTool(
    "list_projects",
    { title: "List Studio projects", description: "The user's Studio projects, newest first, with versions and recent activity.", inputSchema: {}, annotations: readOnly },
    wrap("list_projects", async () => {
      const projects = await context.store.listProjects(context.userId);
      return ok({ projects: projects.map((project) => projectView(project, { includeDoc: false, appUrl: context.appUrl })) });
    }),
  );

  server.registerTool(
    "get_project",
    {
      title: "Read a Studio project",
      description: "The project's full page document (brand, style tokens, sections, content) and recent activity, including edits the user just made in Studio. Read it before editing.",
      inputSchema: { project_id: z.string().uuid() },
      annotations: readOnly,
    },
    wrap("get_project", async (args: { project_id: string }) => {
      const project = await requireProject(context.store, context.userId, args.project_id);
      return ok({ project: projectView(project, { appUrl: context.appUrl }) });
    }),
  );

  server.registerTool(
    "update_project",
    {
      title: "Edit a Studio project",
      description:
        "Apply a small patch; the user sees it live in Studio. `set` maps paths to values: brand.name, brand.tagline, content.headline, content.subhead, content.cta, content.ctaSecondary, content.reassurance, content.closing, content.eyebrow, content.product.{name,price,detail}, style.roles.{background,surface,border,text,textMuted,accent,accentText,secondary} (6-digit hex), style.radius (sharp|soft|round), and whole arrays content.features|steps|faqs|tiers|items or sections. `restyle` re-picks palette and fonts from a mood. `kind` switches page type. Always pass a one-line `summary`. Never invent testimonials or numbers. Returns contrast warnings if a colour change hurts readability.",
      inputSchema: {
        project_id: z.string().uuid(),
        set: z.record(z.string(), z.unknown()).optional(),
        restyle: z
          .object({
            mood: z.string(),
            industry: z.string().optional(),
            scheme: z.enum(["light", "dark"]).optional(),
            radius: z.enum(["sharp", "soft", "round"]).optional(),
            variant: z.number().int().min(0).max(2).optional(),
          })
          .optional(),
        kind: z.enum(PAGE_KINDS).optional(),
        summary: z.string().max(160).optional(),
      },
      annotations: write,
    },
    wrap("update_project", async (args: { project_id: string; set?: Record<string, unknown>; restyle?: unknown; kind?: string; summary?: string }) => {
      const { project_id: id, ...patch } = args;
      const { project, warnings } = await patchProject(context.store, context.userId, id, patch, "agent");
      return ok({ project: projectView(project, { includeDoc: false, appUrl: context.appUrl }), warnings });
    }),
  );

  server.registerTool(
    "export_project",
    {
      title: "Export a Studio project as HTML",
      description: "The finished page as one self-contained HTML document (inline CSS, Google Fonts link, no JavaScript). Write it to the user's codebase or hand it to a host.",
      inputSchema: { project_id: z.string().uuid() },
      annotations: readOnly,
    },
    wrap("export_project", async (args: { project_id: string }) => {
      const project = await requireProject(context.store, context.userId, args.project_id);
      return ok({ project_id: project.id, version: project.version, html: projectHtml(project) });
    }),
  );
}
